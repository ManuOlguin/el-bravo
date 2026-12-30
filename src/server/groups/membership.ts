import "server-only";
import type { GroupRole, Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { emitSeasonRulesChanged, notify } from "@/src/server/notifications";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import { lockOpenSeasons, recomputeOpenSeasons, recomputeSeason, removeFromSeasons, TX_OPTS } from "@/src/server/scoring/recompute";
import { AuthError } from "@/src/server/auth/errors";
import { membershipRole } from "@/src/server/auth/policies";
import { generateInviteCode, inviteExpiresAt, isInviteCodeShape, normalizeInviteCode } from "./invite";
import { signGroupInviteToken, verifyGroupInviteToken } from "./invite-token";
import { getGroupPreviewById, type PublicGroupPreview } from "./public-preview";
import { canInvite, canKick, canSetRole, defaultSuccessor, type GroupRules } from "./permissions";

/** Error de regla de negocio con mensaje para el usuario (es-AR). */
export class GroupError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
    this.name = "GroupError";
  }
}

const INVALID_CODE = "El código no es válido o ya venció.";

type Tx = Prisma.TransactionClient;

/** Null si no está en el grupo. */
export async function activeRole(db: Tx | typeof prisma, groupId: string, userId: string) {
  const m = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, status: true, leftAt: true },
  });
  return membershipRole(m);
}

/** Serializa todo lo que cambia quién está, con qué rol y quién es el dueño. Va primero en la transacción. */
export async function lockGroup(tx: Tx, groupId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM \`Group\` WHERE id = ${groupId} FOR UPDATE`;
  if (!rows.length) throw new AuthError("NOT_FOUND");
}

/** Una cuenta cerrada sigue en sus grupos hasta que termina de borrarse. Con bloqueo: si se está cerrando, espera. */
async function isClosed(tx: Tx, userId: string): Promise<boolean> {
  const [u] = await tx.$queryRaw<{ deletedAt: Date | null }[]>`SELECT deletedAt FROM User WHERE id = ${userId} FOR UPDATE`;
  return !u || u.deletedAt !== null;
}

async function groupRules(tx: Tx, groupId: string): Promise<GroupRules> {
  return tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { ownerId: true, membersCanInvite: true } });
}

async function recomputeAll(seasonIds: string[]) {
  for (const id of seasonIds) await recomputeSeason(id);
}

async function safeNotify(input: Parameters<typeof notify>[0]) {
  try {
    await notify(input);
  } catch (e) {
    console.error(`[notify ${input.type}]`, e); // una notificación nunca rompe la acción
  }
}

async function notifyOwnerChanged(p: { actorId: string; groupId: string; newOwnerId: string; newOwnerName: string; at: Date }) {
  const members = await prisma.groupMember.findMany({
    where: { groupId: p.groupId, leftAt: null, status: "accepted", userId: { not: p.actorId } },
    select: { userId: true },
  });
  if (!members.length) return;
  const stamp = p.at.getTime();
  await safeNotify({
    recipientIds: members.map((m) => m.userId),
    type: "group_owner_changed",
    actorId: p.actorId,
    groupId: p.groupId,
    data: { newOwnerId: p.newOwnerId, newOwnerName: p.newOwnerName },
    dedupeKey: (r) => `group_owner:${p.groupId}:${p.newOwnerId}:${stamp}:${r}`,
  });
}

export async function createGroup(
  creatorId: string,
  input: { name: string; description: string | null; photoUrl: string | null; timezone: string }
): Promise<{ groupId: string }> {
  const group = await prisma.group.create({
    data: {
      name: input.name,
      description: input.description,
      photoUrl: input.photoUrl,
      timezone: input.timezone,
      createdBy: creatorId,
      ownerId: creatorId,
      members: { create: { userId: creatorId, role: "admin", status: "accepted", acceptedAt: new Date() } },
    },
    select: { id: true },
  });
  return { groupId: group.id };
}

export async function updateGroup(
  groupId: string,
  input: { name: string; description: string | null; photoUrl: string | null; timezone: string; membersCanInvite?: boolean },
  actorId: string
): Promise<void> {
  const before = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { timezone: true } });
  await prisma.group.update({ where: { id: groupId }, data: input });
  // Las fechas locales (y por lo tanto los puntos) dependen de la zona del grupo.
  if (before.timezone !== input.timezone) {
    const open = await prisma.season.findMany({ where: { groupId, finalizedAt: null }, select: { id: true, startDate: true, endDate: true, finalizedAt: true } });
    await recomputeAll(open.map((s) => s.id));
    for (const s of open) {
      if (statusOfDbSeason({ ...s, group: { timezone: input.timezone } }) !== "active") continue;
      try {
        await emitSeasonRulesChanged(s.id, actorId, "timezone");
      } catch (e) {
        console.error("[notify season_rules_changed]", e);
      }
    }
  }
}

/** Borra el grupo. Miembros, temporadas, puntos y notificaciones caen por ON DELETE CASCADE. */
export async function deleteGroup(ownerId: string, groupId: string, confirmName: string): Promise<{ name: string }> {
  return prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const g = await tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { name: true, ownerId: true } });
    if (g.ownerId !== ownerId) throw new AuthError("FORBIDDEN"); // pudo pasar a otra persona recién
    if (confirmName.trim().toLowerCase() !== g.name.trim().toLowerCase()) {
      throw new GroupError("Escribí el nombre del grupo tal como está.");
    }
    await tx.group.delete({ where: { id: groupId } });
    return { name: g.name };
  });
}

export async function transferGroupOwnership(ownerId: string, groupId: string, newOwnerId: string): Promise<{ newOwnerName: string }> {
  if (ownerId === newOwnerId) throw new GroupError("El grupo ya es tuyo.");
  const now = new Date();
  const newOwnerName = await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    if ((await groupRules(tx, groupId)).ownerId !== ownerId) throw new AuthError("FORBIDDEN");
    if (!(await activeRole(tx, groupId, newOwnerId)) || (await isClosed(tx, newOwnerId))) throw new GroupError("Esa persona ya no es miembro del grupo.");
    const m = await tx.groupMember.update({
      where: { groupId_userId: { groupId, userId: newOwnerId } },
      data: { role: "admin" }, // el dueño siempre es admin
      select: { user: { select: { id: true, name: true } } },
    });
    await tx.group.update({ where: { id: groupId }, data: { ownerId: newOwnerId } });
    return personName(m.user);
  });
  await notifyOwnerChanged({ actorId: ownerId, groupId, newOwnerId, newOwnerName, at: now });
  return { newOwnerName };
}

/** El código vigente. Si venció, se renueva solo; `regenerate` lo cambia aunque sirva (solo admins). */
export async function getOrCreateInviteCode(groupId: string, regenerate: boolean): Promise<{ code: string; expiresAt: Date }> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = new Date();
    const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { inviteCode: true, inviteCodeExpiresAt: true } });
    const stillValid = g.inviteCode && isInviteCodeShape(g.inviteCode) && g.inviteCodeExpiresAt && g.inviteCodeExpiresAt > now;
    if (stillValid && !regenerate) return { code: g.inviteCode!, expiresAt: g.inviteCodeExpiresAt! };
    const code = generateInviteCode();
    const expiresAt = inviteExpiresAt(now);
    try {
      // Solo si sigue siendo el código que leímos: si otro lo renovó recién, se relee y se devuelve el suyo.
      const { count } = await prisma.group.updateMany({ where: { id: groupId, inviteCode: g.inviteCode }, data: { inviteCode: code, inviteCodeExpiresAt: expiresAt } });
      if (count === 1) return { code, expiresAt };
    } catch (e) {
      if ((e as { code?: string })?.code !== "P2002") throw e; // choque de unique: probar otro
    }
  }
  throw new Error("No se pudo generar un código de invitación único");
}

/** ¿Esta persona puede invitar a este grupo ahora? */
export async function assertCanInvite(groupId: string, userId: string): Promise<void> {
  const [rules, role] = await Promise.all([
    prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { ownerId: true, membersCanInvite: true } }),
    activeRole(prisma, groupId, userId),
  ]);
  if (!canInvite(rules, { userId, role })) throw new AuthError("FORBIDDEN");
}

/**
 * Alta (o reingreso) de un usuario a un grupo. Siempre queda como `member`: un admin que se fue y vuelve
 * NO recupera el rol. Entra también a las temporadas que no terminaron (lo hace el recálculo).
 * `allowRemoved`: un expulsado solo puede volver con una invitación personal de un admin.
 */
export async function addMember(
  groupId: string,
  userId: string,
  opts: { allowRemoved: boolean; now?: Date }
): Promise<{ groupId: string; alreadyMember: boolean }> {
  const now = opts.now ?? new Date();
  const alreadyMember = await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const existing = await tx.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
    if (existing && membershipRole(existing)) return true;
    if (existing?.status === "removed" && !opts.allowRemoved) {
      throw new GroupError("Un admin te sacó de este grupo. Pedile que te invite de nuevo.");
    }
    const data = { role: "member" as GroupRole, status: "accepted" as const, leftAt: null, joinedAt: now, acceptedAt: now };
    if (existing) await tx.groupMember.update({ where: { id: existing.id }, data });
    else await tx.groupMember.create({ data: { groupId, userId, ...data } });
    return false;
  });
  if (alreadyMember) return { groupId, alreadyMember };

  await recomputeOpenSeasons(groupId, now);
  const admins = await prisma.groupMember.findMany({
    where: { groupId, role: "admin", leftAt: null, status: "accepted", userId: { not: userId } },
    select: { userId: true },
  });
  if (admins.length) {
    const stamp = now.getTime();
    await safeNotify({
      recipientIds: admins.map((a) => a.userId),
      type: "member_joined",
      actorId: userId,
      groupId,
      dedupeKey: (recipientId) => `member_joined:${groupId}:${userId}:${stamp}:${recipientId}`,
    });
  }
  return { groupId, alreadyMember };
}

export async function joinGroupByCode(userId: string, rawCode: string): Promise<{ groupId: string; alreadyMember: boolean }> {
  const code = normalizeInviteCode(rawCode);
  if (!isInviteCodeShape(code)) throw new GroupError(INVALID_CODE);
  const group = await prisma.group.findFirst({
    where: { inviteCode: code, inviteCodeExpiresAt: { gt: new Date() } },
    select: { id: true },
  });
  if (!group) throw new GroupError(INVALID_CODE);
  return addMember(group.id, userId, { allowRemoved: false });
}

/**
 * Salir. Si es el dueño, el grupo pasa a `successorId` o al más antiguo. Si es el único miembro, se borra; con
 * `deleteIfAlone: false`, avisa en vez de borrarlo.
 */
export async function leaveGroup(
  userId: string,
  groupId: string,
  opts: { successorId?: string; deleteIfAlone?: boolean; now?: Date } = {}
): Promise<{ deleted: boolean; groupName: string; newOwner: { id: string; name: string } | null }> {
  const now = opts.now ?? new Date();
  const r = await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const seasonIds = await lockOpenSeasons(tx, groupId);
    const group = await tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { name: true, ownerId: true } });
    const role = await activeRole(tx, groupId, userId);
    if (!role) throw new AuthError("NOT_FOUND");
    const others = await tx.groupMember.findMany({
      where: { groupId, leftAt: null, status: "accepted", userId: { not: userId } },
      select: { userId: true, role: true, joinedAt: true, user: { select: { id: true, name: true, deletedAt: true } } },
    });
    const open = others.filter((o) => !o.user.deletedAt);
    // Eligió a quién dejárselo: si esa persona ya no está, se avisa. Tampoco se borra el grupo si en el medio quedó solo.
    if (opts.successorId && !open.some((o) => o.userId === opts.successorId)) {
      throw new GroupError("Esa persona ya no está en el grupo. Elegí a otra.");
    }
    if (others.length === 0) {
      if (opts.deleteIfAlone === false) throw new GroupError("Quedaste como único miembro: si salís, el grupo se borra. Probá de nuevo para confirmarlo.");
      await tx.group.delete({ where: { id: groupId } });
      return { deleted: true, groupName: group.name, newOwner: null };
    }
    let newOwner: { id: string; name: string } | null = null;
    // Sin dueño cargado, el último admin que se va también deja el grupo en manos de alguien.
    if (group.ownerId === userId || (!group.ownerId && role === "admin" && !others.some((o) => o.role === "admin"))) {
      // Si solo quedan cuentas cerradas, lo recibe una: al terminar de borrarse, sale y se lleva el grupo.
      const heir = opts.successorId ? open.find((o) => o.userId === opts.successorId) : defaultSuccessor(open.length ? open : others);
      if (!heir) throw new GroupError("Esa persona ya no está en el grupo. Elegí a otra.");
      await tx.groupMember.update({ where: { groupId_userId: { groupId, userId: heir.userId } }, data: { role: "admin" } });
      await tx.group.update({ where: { id: groupId }, data: { ownerId: heir.userId } });
      newOwner = { id: heir.userId, name: personName(heir.user) };
    }
    await removeFromSeasons(tx, seasonIds, userId, { now }); // antes de sacarlo: el último cálculo lo necesita adentro
    await tx.groupMember.update({ where: { groupId_userId: { groupId, userId } }, data: { leftAt: now } });
    return { deleted: false, groupName: group.name, newOwner };
  }, TX_OPTS);
  if (r.newOwner) await notifyOwnerChanged({ actorId: userId, groupId, newOwnerId: r.newOwner.id, newOwnerName: r.newOwner.name, at: now });
  return r;
}

/** Sacar a alguien. `disqualify`: por trampa, sin puntos ni premios en la temporada en curso. */
export async function kickMember(
  actorId: string,
  groupId: string,
  targetId: string,
  opts: { disqualify?: boolean; now?: Date } = {}
): Promise<{ name: string; annulled: boolean }> {
  if (actorId === targetId) throw new GroupError("No podés expulsarte a vos mismo.");
  const now = opts.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const seasonIds = await lockOpenSeasons(tx, groupId);
    const rules = await groupRules(tx, groupId);
    const actorRole = await activeRole(tx, groupId, actorId);
    const targetRole = await activeRole(tx, groupId, targetId);
    if (!targetRole) throw new GroupError("Esa persona ya no es miembro del grupo.");
    if (!canKick(rules, { userId: actorId, role: actorRole }, { userId: targetId, role: targetRole })) throw new AuthError("FORBIDDEN");
    const { annulled } = await removeFromSeasons(tx, seasonIds, targetId, { now, ...(opts.disqualify ? { disqualifiedById: actorId } : {}) });
    const m = await tx.groupMember.update({
      where: { groupId_userId: { groupId, userId: targetId } },
      data: { leftAt: now, status: "removed", respondedAt: now, respondedBy: actorId },
      select: { user: { select: { id: true, name: true } } },
    });
    return { name: personName(m.user), annulled };
  }, TX_OPTS);
}

export async function setMemberRole(actorId: string, groupId: string, targetId: string, role: GroupRole): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const rules = await groupRules(tx, groupId);
    const actorRole = await activeRole(tx, groupId, actorId);
    const current = await activeRole(tx, groupId, targetId);
    if (!current) throw new GroupError("Esa persona ya no es miembro del grupo.");
    if (!canSetRole(rules, { userId: actorId, role: actorRole }, { userId: targetId, role: current }, role)) throw new AuthError("FORBIDDEN");
    if (current === role) return;
    if (current === "admin" && role === "member") {
      const admins = await tx.groupMember.count({ where: { groupId, role: "admin", leftAt: null, status: "accepted" } });
      if (admins <= 1) throw new GroupError("Tiene que quedar al menos un admin.");
    }
    await tx.groupMember.update({ where: { groupId_userId: { groupId, userId: targetId } }, data: { role } });
  });
}

/**
 * Invitar amigos (seguimiento mutuo) a un grupo. Los que ya son miembros se saltean.
 * La invitación viaja como notificación `member_joined` con `data.kind = "invite"` (no hace falta un
 * tipo nuevo) y un `href` a `/groups/join?token=<JWT de 7 días>` que solo sirve para ese usuario.
 */
export async function inviteFriends(inviterId: string, groupId: string, userIds: string[]): Promise<{ invited: number }> {
  const ids = [...new Set(userIds)].filter((id) => id !== inviterId);
  if (ids.length === 0) return { invited: 0 };

  const friends = await prisma.user.findMany({
    where: {
      id: { in: ids },
      isActive: true,
      followers: { some: { followerId: inviterId } },
      following: { some: { followingId: inviterId } },
    },
    select: { id: true },
  });
  if (friends.length !== ids.length) throw new GroupError("Solo podés invitar a tus amigos.");

  const members = await prisma.groupMember.findMany({
    where: { groupId, userId: { in: ids }, leftAt: null, status: "accepted" },
    select: { userId: true },
  });
  const already = new Set(members.map((m) => m.userId));
  const targets = ids.filter((id) => !already.has(id));

  if ((await activeRole(prisma, groupId, inviterId)) !== "admin") {
    const removed = await prisma.groupMember.count({ where: { groupId, userId: { in: targets }, status: "removed" } });
    if (removed) throw new GroupError("Solo un admin puede invitar a quien expulsaron del grupo.");
  }

  const day = new Date().toISOString().slice(0, 10);
  for (const userId of targets) {
    const token = await signGroupInviteToken({ groupId, userId, inviterId });
    await safeNotify({
      recipientIds: [userId],
      type: "member_joined",
      actorId: inviterId,
      groupId,
      data: { kind: "invite", groupId, inviterId, href: `/groups/join?token=${encodeURIComponent(token)}` },
      // una invitación por grupo/destinatario por día (reintentos o doble click no duplican)
      dedupeKey: (recipientId) => `group_invite:${groupId}:${recipientId}:${day}`,
    });
  }
  return { invited: targets.length };
}

/** Unirse con una invitación personal. Solo funciona para el destinatario. */
export async function joinGroupByInviteToken(userId: string, token: string): Promise<{ groupId: string; alreadyMember: boolean }> {
  const payload = await verifyGroupInviteToken(token);
  if (!payload) throw new GroupError("La invitación no es válida o ya venció.");
  if (payload.userId !== userId) throw new GroupError("Esta invitación no es para vos.");
  const group = await prisma.group.findUnique({ where: { id: payload.groupId }, select: { id: true, ownerId: true, membersCanInvite: true } });
  if (!group) throw new GroupError("El grupo ya no existe.");
  // Vale mientras quien la mandó pueda invitar. A un expulsado solo lo trae de vuelta un admin.
  const inviterRole = await activeRole(prisma, group.id, payload.inviterId);
  if (!canInvite(group, { userId: payload.inviterId, role: inviterRole })) {
    throw new GroupError("La invitación ya no es válida: pedile una nueva a un admin del grupo.");
  }
  const membership = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId } },
    select: { status: true, respondedAt: true },
  });
  // `iat` tiene precisión de segundos: si la expulsión cae en el mismo segundo, la invitación vale.
  if (membership?.status === "removed" && membership.respondedAt && Math.floor(membership.respondedAt.getTime() / 1000) * 1000 > payload.issuedAt.getTime()) {
    throw new GroupError("Te sacaron del grupo después de esta invitación: pedile una nueva a un admin.");
  }
  return addMember(group.id, userId, { allowRemoved: inviterRole === "admin" });
}

/** Datos para la pantalla "Te invitaron a…" (sin unirse todavía). */
export async function previewInviteToken(
  userId: string,
  token: string
): Promise<
  | { ok: true; groupId: string; groupName: string; inviterName: string; alreadyMember: boolean; preview: PublicGroupPreview }
  | { ok: false; error: string }
> {
  const payload = await verifyGroupInviteToken(token);
  if (!payload) return { ok: false, error: "La invitación no es válida o ya venció." };
  if (payload.userId !== userId) return { ok: false, error: "Esta invitación no es para vos." };
  const [preview, inviter, role] = await Promise.all([
    getGroupPreviewById(payload.groupId),
    prisma.user.findUnique({ where: { id: payload.inviterId }, select: { id: true, name: true, deletedAt: true } }),
    activeRole(prisma, payload.groupId, userId),
  ]);
  if (!preview) return { ok: false, error: "El grupo ya no existe." };
  return {
    ok: true,
    groupId: payload.groupId,
    groupName: preview.name,
    inviterName: inviter && !inviter.deletedAt ? personName(inviter) : "Alguien",
    alreadyMember: !!role,
    preview,
  };
}

/** Id del grupo de ese código si la persona ya es miembro; si no, null. */
export async function memberGroupByCode(userId: string, rawCode: string): Promise<string | null> {
  const code = normalizeInviteCode(rawCode);
  if (!isInviteCodeShape(code)) return null;
  const group = await prisma.group.findFirst({ where: { inviteCode: code, inviteCodeExpiresAt: { gt: new Date() } }, select: { id: true } });
  return group && (await activeRole(prisma, group.id, userId)) ? group.id : null;
}
