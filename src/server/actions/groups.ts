"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireGroupAdmin, requireGroupMember, requireGroupOwner, requireUser } from "@/src/server/auth/dal";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { rateLimit, retryAfterMinutes } from "@/src/server/account/rate-limit";
import {
  createGroup,
  deleteGroup,
  assertCanInvite,
  getOrCreateInviteCode,
  inviteFriends,
  joinGroupByInviteToken,
  GroupError,
  joinGroupByCode,
  kickMember,
  leaveGroup,
  lockGroup,
  setMemberRole,
  transferGroupOwnership,
  updateGroup,
} from "@/src/server/groups/membership";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import { createGroupSchema, idSchema, inviteCodeInputSchema, roleSchema, updateGroupSchema } from "@/src/server/groups/schemas";
import { canDisqualifyClosed, canRestorePoints } from "@/src/server/groups/permissions";
import { activeMemberIds } from "@/src/server/groups/queries";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { AuthError } from "@/src/server/auth/errors";
import { membershipRole } from "@/src/server/auth/policies";
import { notify } from "@/src/server/notifications";
import { DisqualifyError, disqualifyInClosedSeason, undoDisqualification, type ResultChange } from "@/src/server/scoring/disqualify";
import { lockSeason } from "@/src/server/scoring/recompute";
import { isAllowedPhotoUrl } from "@/src/server/media/service";

const PHOTO_URL_ERROR = "Subí la foto desde la app.";

const JOIN_LIMIT = { max: 10, windowMs: 15 * 60_000 };

/** runAction + errores de regla de negocio de grupos. */
async function groupAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  return runAction(async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof GroupError || e instanceof DisqualifyError) return fail(e.userMessage);
      throw e;
    }
  });
}

function parseId(id: unknown) {
  return parseInput(idSchema, id);
}

export async function createGroupAction(input: {
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  timezone?: string;
}): Promise<ActionResult<{ groupId: string }>> {
  return groupAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(createGroupSchema, input);
    if (!parsed.ok) return parsed.result;
    // La foto del grupo se sube después, desde la configuración (con confirmUpload).
    if (parsed.data.photoUrl !== null) return fail(PHOTO_URL_ERROR, { photoUrl: [PHOTO_URL_ERROR] });
    const r = await createGroup(me.id, parsed.data);
    return ok(r, "Grupo creado.");
  });
}

export async function updateGroupAction(
  groupId: string,
  input: { name: string; description?: string | null; photoUrl?: string | null; timezone: string; membersCanInvite?: boolean }
): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const id = parseId(groupId);
    if (!id.ok) return id.result;
    const user = await requireGroupAdmin(id.data);
    const parsed = parseInput(updateGroupSchema, input);
    if (!parsed.ok) return parsed.result;
    const current = await prisma.group.findUniqueOrThrow({ where: { id: id.data }, select: { photoUrl: true } });
    if (!isAllowedPhotoUrl(parsed.data.photoUrl, current.photoUrl, { kind: "group", groupId: id.data })) {
      return fail(PHOTO_URL_ERROR, { photoUrl: [PHOTO_URL_ERROR] });
    }
    await updateGroup(id.data, parsed.data, user.id);
    revalidatePath(`/group/${id.data}`);
    return ok(undefined, "Grupo actualizado.");
  });
}

export async function deleteGroupAction(groupId: string, confirmName: string): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const id = parseId(groupId);
    if (!id.ok) return id.result;
    const { user } = await requireGroupOwner(id.data);
    const name = parseInput(z.string().max(200), confirmName);
    if (!name.ok) return name.result;
    const g = await deleteGroup(user.id, id.data, name.data);
    return ok(undefined, `Borraste ${g.name}`);
  });
}

export async function transferGroupOwnershipAction(groupId: string, userId: string): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const gid = parseId(groupId);
    if (!gid.ok) return gid.result;
    const uid = parseId(userId);
    if (!uid.ok) return uid.result;
    const { user } = await requireGroupOwner(gid.data);
    const r = await transferGroupOwnership(user.id, gid.data, uid.data);
    revalidatePath(`/group/${gid.data}`);
    return ok(undefined, `Ahora el grupo es de ${r.newOwnerName}`);
  });
}

export async function getInviteCodeAction(groupId: string): Promise<ActionResult<{ code: string; expiresAt: Date }>> {
  return groupAction(async () => {
    const id = parseId(groupId);
    if (!id.ok) return id.result;
    const { user } = await requireGroupMember(id.data);
    await assertCanInvite(id.data, user.id);
    return ok(await getOrCreateInviteCode(id.data, false));
  });
}

export async function regenerateInviteCodeAction(groupId: string): Promise<ActionResult<{ code: string; expiresAt: Date }>> {
  return groupAction(async () => {
    const id = parseId(groupId);
    if (!id.ok) return id.result;
    await requireGroupAdmin(id.data);
    return ok(await getOrCreateInviteCode(id.data, true), "Generamos un código nuevo. El anterior ya no sirve.");
  });
}

export async function joinGroupAction(code: string): Promise<ActionResult<{ groupId: string }>> {
  return groupAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(inviteCodeInputSchema, code);
    if (!parsed.ok) return parsed.result;
    const limit = rateLimit(`join:${me.id}`, JOIN_LIMIT);
    if (!limit.ok) return fail(`Demasiados intentos. Probá de nuevo en ${retryAfterMinutes(limit.retryAfterS)} minutos.`);
    const r = await joinGroupByCode(me.id, parsed.data);
    revalidatePath(`/group/${r.groupId}`);
    return ok({ groupId: r.groupId }, r.alreadyMember ? "Ya sos miembro de este grupo." : "¡Te uniste al grupo!");
  });
}

export async function leaveGroupAction(groupId: string, opts?: { successorId?: string; deleteIfAlone?: boolean }): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const id = parseId(groupId);
    if (!id.ok) return id.result;
    const { user } = await requireGroupMember(id.data);
    const o = parseInput(z.object({ successorId: idSchema.optional(), deleteIfAlone: z.boolean().default(false) }).default({ deleteIfAlone: false }), opts);
    if (!o.ok) return o.result;
    const r = await leaveGroup(user.id, id.data, o.data);
    revalidatePath(`/group/${id.data}`);
    return ok(undefined, r.newOwner ? `Saliste de ${r.groupName}. Ahora el grupo es de ${r.newOwner.name}` : `Saliste de ${r.groupName}`);
  });
}

export async function kickMemberAction(groupId: string, userId: string, opts?: { disqualify?: boolean }): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const gid = parseId(groupId);
    if (!gid.ok) return gid.result;
    const uid = parseId(userId);
    if (!uid.ok) return uid.result;
    const admin = await requireGroupAdmin(gid.data);
    const o = parseInput(z.object({ disqualify: z.boolean().optional() }).default({}), opts);
    if (!o.ok) return o.result;
    const r = await kickMember(admin.id, gid.data, uid.data, o.data);
    revalidatePath(`/group/${gid.data}`);
    if (!o.data.disqualify) return ok(undefined, `Expulsaste a ${r.name}`);
    return ok(undefined, r.annulled ? `Expulsaste a ${r.name} y anulaste sus puntos` : `Expulsaste a ${r.name}. No había puntos en juego para anular`);
  });
}

export async function inviteFriendsToGroupAction(groupId: string, userIds: string[]): Promise<ActionResult<{ invited: number }>> {
  return groupAction(async () => {
    await requireUser();
    const gid = parseId(groupId);
    if (!gid.ok) return gid.result;
    const ids = parseInput(z.array(idSchema).min(1, { error: "Elegí al menos un amigo." }).max(100), userIds);
    if (!ids.ok) return ids.result;
    const { user } = await requireGroupMember(gid.data);
    await assertCanInvite(gid.data, user.id);
    const r = await inviteFriends(user.id, gid.data, ids.data);
    const msg =
      r.invited === 0 ? "Ya estaban todos en el grupo." : r.invited === 1 ? "Mandaste 1 invitación" : `Mandaste ${r.invited} invitaciones`;
    return ok(r, msg);
  });
}

export async function joinGroupByInviteTokenAction(token: string): Promise<ActionResult<{ groupId: string }>> {
  return groupAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(z.string().min(1).max(2048), token);
    if (!parsed.ok) return fail("La invitación no es válida o ya venció.");
    const r = await joinGroupByInviteToken(me.id, parsed.data);
    revalidatePath(`/group/${r.groupId}`);
    return ok({ groupId: r.groupId }, r.alreadyMember ? "Ya sos miembro de este grupo." : "¡Te uniste al grupo!");
  });
}

export async function setMemberRoleAction(groupId: string, userId: string, role: "admin" | "member"): Promise<ActionResult<void>> {
  return groupAction(async () => {
    await requireUser();
    const gid = parseId(groupId);
    if (!gid.ok) return gid.result;
    const uid = parseId(userId);
    if (!uid.ok) return uid.result;
    const r = parseInput(roleSchema, role);
    if (!r.ok) return r.result;
    const admin = await requireGroupAdmin(gid.data);
    await setMemberRole(admin.id, gid.data, uid.data, r.data);
    revalidatePath(`/group/${gid.data}`);
    return ok(undefined, uid.data === admin.id && r.data === "member" ? "Ya no sos admin" : "Cambiaste el rol");
  });
}

/** ¿Se los anuló quien hoy es dueño? Si el grupo cambió de dueño después, no. */
async function annulledByOwner(tx: Prisma.TransactionClient, seasonId: string, userId: string, ownerId: string | null): Promise<boolean> {
  const m = await tx.seasonMember.findUnique({ where: { seasonId_userId: { seasonId, userId } }, select: { disqualifiedById: true } });
  return !!ownerId && m?.disqualifiedById === ownerId;
}

/**
 * Permiso para anular los puntos de alguien en una temporada cerrada, o devolvérselos en cualquiera. Se decide en
 * `authorize`, dentro de la transacción que escribe y con el grupo y la temporada bloqueados.
 */
async function requireCanDisqualify(seasonId: unknown, userId: unknown, mode: "annul" | "restore") {
  await requireUser(); // sesión antes de validar o buscar
  const sid = idSchema.parse(seasonId);
  const uid = idSchema.parse(userId);
  const [season, target] = await Promise.all([
    prisma.season.findUnique({ where: { id: sid }, select: { id: true, name: true, groupId: true } }),
    prisma.user.findUnique({ where: { id: uid }, select: { id: true, name: true, deletedAt: true } }),
  ]);
  if (!season) throw new AuthError("NOT_FOUND");
  const { user } = await requireGroupMember(season.groupId);
  if (!target) throw new AuthError("NOT_FOUND");
  const seen = { outside: false };
  const authorize = async (tx: Prisma.TransactionClient) => {
    await lockGroup(tx, season.groupId);
    if (!(await lockSeason(tx, season.id))) throw new AuthError("NOT_FOUND");
    const now = await tx.season.findUniqueOrThrow({ where: { id: season.id }, select: { resultsPublishedAt: true, group: { select: { ownerId: true, membersCanInvite: true } } } });
    const roles = await tx.groupMember.findMany({ where: { groupId: season.groupId, userId: { in: [user.id, uid] } }, select: { userId: true, role: true, status: true, leftAt: true } });
    const person = (id: string) => ({ userId: id, role: membershipRole(roles.find((m) => m.userId === id) ?? null) });
    const published = { published: !!now.resultsPublishedAt };
    const allowed =
      mode === "annul"
        ? canDisqualifyClosed(now.group, person(user.id), person(uid), published)
        : canRestorePoints(now.group, person(user.id), person(uid), published, await annulledByOwner(tx, season.id, uid, now.group.ownerId));
    if (!allowed) throw new AuthError("FORBIDDEN");
    seen.outside = person(uid).role === null;
  };
  return { user, season, target, authorize, seen };
}

/** `hidden`: en juego con los puntos tapados. Se puede hacer, pero cómo queda la tabla no se muestra. */
export type DisqualifyPreview = ResultChange & { hidden?: true };

/**
 * Lo que una vista previa puede mostrar es lo mismo que la tabla: sellada, nada, ni al dueño; con los puntos tapados,
 * tampoco. Sin las filas que no compiten: los puntos de un descalificado no los ve nadie.
 */
async function previewFor(seasonId: string, targetId: string, run: () => Promise<ResultChange>): Promise<ActionResult<DisqualifyPreview>> {
  const change = await run(); // primero el permiso, que se decide ahí adentro
  const s = await prisma.season.findUniqueOrThrow({
    where: { id: seasonId },
    select: { startDate: true, endDate: true, finalizedAt: true, resultsPublishedAt: true, resultsOpenedAt: true, pointsVisibility: true, group: { select: { timezone: true } } },
  });
  if (!s.finalizedAt || !s.resultsPublishedAt) {
    const status = statusOfDbSeason(s);
    if (status === "ended" || status === "finalized") {
      if (!s.finalizedAt || !s.resultsOpenedAt) return fail('Primero tocá "Ver los resultados".');
    } else if (s.pointsVisibility !== "all") return ok({ before: [], after: [], awards: [], hidden: true });
  }
  const { before, after, awards } = change;
  const was = new Set(before.filter((r) => r.rank !== null).map((r) => r.userId));
  return ok({ before: before.filter((r) => r.rank !== null), after: after.filter((r) => r.rank !== null && (was.has(r.userId) || r.userId !== targetId)), awards });
}

export async function previewDisqualificationAction(seasonId: string, userId: string): Promise<ActionResult<DisqualifyPreview>> {
  return groupAction(async () => {
    const { user, season, target, authorize } = await requireCanDisqualify(seasonId, userId, "annul");
    return previewFor(season.id, target.id, () => disqualifyInClosedSeason({ seasonId: season.id, userId: target.id, byId: user.id, dryRun: true, authorize }));
  });
}

export async function disqualifyMemberAction(seasonId: string, userId: string): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const { user, season, target, authorize } = await requireCanDisqualify(seasonId, userId, "annul");
    const now = new Date();
    await disqualifyInClosedSeason({ seasonId: season.id, userId: target.id, byId: user.id, now, authorize });
    const name = personName(target);
    try {
      const members = await activeMemberIds(season.groupId);
      await notify({
        recipientIds: members.filter((id) => id !== user.id),
        type: "season_rules_changed",
        actorId: user.id,
        groupId: season.groupId,
        seasonId: season.id,
        data: { kind: "member_disqualified", userId: target.id, name },
        dedupeKey: (r) => `disqualified:${season.id}:${target.id}:${now.getTime()}:${r}`,
      });
    } catch (e) {
      console.error("[notify member_disqualified]", e); // una notificación nunca rompe la acción
    }
    revalidatePath(`/group/${season.groupId}`, "layout");
    return ok(undefined, `Anulaste los puntos de ${name}`);
  });
}

export async function previewUndoDisqualificationAction(seasonId: string, userId: string): Promise<ActionResult<DisqualifyPreview>> {
  return groupAction(async () => {
    const { season, target, authorize } = await requireCanDisqualify(seasonId, userId, "restore");
    return previewFor(season.id, target.id, () => undoDisqualification({ seasonId: season.id, userId: target.id, dryRun: true, authorize }));
  });
}

export async function undoDisqualificationAction(seasonId: string, userId: string): Promise<ActionResult<void>> {
  return groupAction(async () => {
    const { user, season, target, authorize, seen } = await requireCanDisqualify(seasonId, userId, "restore");
    const now = new Date();
    await undoDisqualification({ seasonId: season.id, userId: target.id, now, authorize });
    const name = personName(target);
    if (target.id !== user.id && !target.deletedAt) {
      try {
        await notify({
          recipientIds: [target.id],
          type: "season_rules_changed",
          actorId: user.id,
          groupId: season.groupId,
          seasonId: season.id,
          data: { kind: "member_restored", userId: target.id, name, outside: seen.outside },
          dedupeKey: (r) => `restored:${season.id}:${target.id}:${now.getTime()}:${r}`,
        });
      } catch (e) {
        console.error("[notify member_restored]", e); // una notificación nunca rompe la acción
      }
    }
    revalidatePath(`/group/${season.groupId}`, "layout");
    return ok(undefined, `Le devolviste los puntos a ${name}`);
  });
}
