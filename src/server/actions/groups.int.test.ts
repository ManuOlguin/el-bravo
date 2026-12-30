import { describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/notifications", async (orig) => ({
  ...(await orig<typeof import("@/src/server/notifications")>()),
  notify: vi.fn(async () => {}),
}));

import {
  createGroupAction,
  updateGroupAction,
  deleteGroupAction,
  getInviteCodeAction,
  regenerateInviteCodeAction,
  joinGroupAction,
  leaveGroupAction,
  kickMemberAction,
  setMemberRoleAction,
  transferGroupOwnershipAction,
} from "./groups";
import { getGroupForMember } from "@/src/server/groups/queries";
import { requireGroupOwner } from "@/src/server/auth/dal";
import { notify } from "@/src/server/notifications";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { __clearRateLimits } from "@/src/server/account/rate-limit";
import { localDateToDbDate } from "@/src/lib/time";
import { updateGroup } from "@/src/server/groups/membership";
import { NOW, TZ as BLIND_TZ, blindSeason } from "@/tests/setup/blind-season";

type U = { id: string; email: string };
async function user(name: string): Promise<U> {
  return prisma.user.create({ data: { email: `${name.toLowerCase()}@private.com`, passwordHash: "x", name } });
}
async function as(u: U) {
  cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
}
async function member(groupId: string, userId: string) {
  return prisma.groupMember.findUniqueOrThrow({ where: { groupId_userId: { groupId, userId } } });
}
function unwrap<T>(r: { ok: true; data: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(`esperaba ok, vino: ${r.error}`);
  return r.data;
}

async function groupWith(admin: U, ...members: U[]) {
  await as(admin);
  const { groupId } = unwrap(await createGroupAction({ name: "Los Bravos", description: "Desc" }));
  for (const m of members) await prisma.groupMember.create({ data: { groupId, userId: m.id, role: "member" } });
  return groupId;
}

describe("group actions", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
    __clearRateLimits();
    vi.mocked(notify).mockClear();
  });

  describe("crear / editar / borrar", () => {
    it("crea con descripción y el creador queda admin", async () => {
      const ana = await user("Ana");
      await as(ana);
      const { groupId } = unwrap(await createGroupAction({ name: "  Los Bravos ", description: "Entrenamos juntos", photoUrl: null }));
      const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, include: { members: true } });
      expect(g).toMatchObject({ name: "Los Bravos", description: "Entrenamos juntos", timezone: "America/Argentina/Buenos_Aires", createdBy: ana.id });
      expect(g.members).toMatchObject([{ userId: ana.id, role: "admin", status: "accepted", leftAt: null }]);
    });

    it("valida el nombre y la zona horaria", async () => {
      await as(await user("Ana"));
      const r = await createGroupAction({ name: " ", timezone: "Nope/Nope" });
      expect(r.ok === false && r.fieldErrors?.name && r.fieldErrors?.timezone).toBeTruthy();
    });

    it("solo un admin edita", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      await as(beto);
      expect(await updateGroupAction(groupId, { name: "X", timezone: "UTC" })).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
      await as(ana);
      expect((await updateGroupAction(groupId, { name: "Nuevo", description: null, timezone: "America/Montevideo" })).ok).toBe(true);
      expect(await prisma.group.findUniqueOrThrow({ where: { id: groupId } })).toMatchObject({ name: "Nuevo", description: null, timezone: "America/Montevideo" });
    });

    it("borrar: solo el dueño, escribiendo el nombre", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const groupId = await groupWith(ana, beto, caro);
      unwrap(await setMemberRoleAction(groupId, beto.id, "admin"));
      for (const u of [beto, caro]) {
        await as(u);
        expect(await deleteGroupAction(groupId, "Los Bravos")).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
      }
      await as(ana);
      expect(await deleteGroupAction(groupId, "Los Brav")).toMatchObject({ ok: false, error: "Escribí el nombre del grupo tal como está." });
      expect(await prisma.group.count()).toBe(1);
      expect(await deleteGroupAction(groupId, "  los bravos ")).toMatchObject({ ok: true, message: "Borraste Los Bravos" });
      expect(await prisma.group.count()).toBe(0);
      expect(await prisma.groupMember.count()).toBe(0);
    });
  });

  describe("códigos de invitación", () => {
    it("un miembro ve el código y no lo regenera; con el ajuste apagado, no lo ve", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };
      await as(beto);
      const a = unwrap(await getInviteCodeAction(groupId));
      expect(a.code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
      const days = (a.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.99);
      expect(days).toBeLessThan(7.01);
      expect(await regenerateInviteCodeAction(groupId)).toMatchObject(DENIED);
      await as(ana);
      expect(unwrap(await getInviteCodeAction(groupId)).code).toBe(a.code);
      expect(unwrap(await regenerateInviteCodeAction(groupId)).code).not.toBe(a.code);
      unwrap(await updateGroupAction(groupId, { name: "Los Bravos", timezone: "America/Argentina/Buenos_Aires", membersCanInvite: false }));
      expect((await getInviteCodeAction(groupId)).ok).toBe(true); // un admin siempre puede
      await as(beto);
      expect(await getInviteCodeAction(groupId)).toMatchObject(DENIED);
      // Guardar sin el campo no lo cambia.
      await as(ana);
      unwrap(await updateGroupAction(groupId, { name: "Los Bravos", timezone: "America/Argentina/Buenos_Aires" }));
      expect((await prisma.group.findUniqueOrThrow({ where: { id: groupId } })).membersCanInvite).toBe(false);
    });

    it("un código vencido se renueva solo al pedirlo, y dos pedidos juntos reciben el mismo", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      const old = unwrap(await getInviteCodeAction(groupId));
      await prisma.group.update({ where: { id: groupId }, data: { inviteCodeExpiresAt: new Date(Date.now() - 1000) } });
      await as(beto);
      const [x, y] = (await Promise.all([getInviteCodeAction(groupId), getInviteCodeAction(groupId)])).map(unwrap);
      expect(x.code).not.toBe(old.code);
      expect(y.code).toBe(x.code);
    });

    it("se une con el código en minúsculas y avisa a los admins", async () => {
      const ana = await user("Ana");
      const caro = await user("Caro");
      const groupId = await groupWith(ana);
      const { code } = unwrap(await getInviteCodeAction(groupId));
      await as(caro);
      expect(unwrap(await joinGroupAction(` ${code.toLowerCase()} `))).toEqual({ groupId });
      expect(await member(groupId, caro.id)).toMatchObject({ role: "member", status: "accepted", leftAt: null });
      expect(notify).toHaveBeenCalledTimes(1);
      const arg = vi.mocked(notify).mock.calls[0][0];
      expect(arg).toMatchObject({ recipientIds: [ana.id], type: "member_joined", actorId: caro.id, groupId });
      expect(arg.dedupeKey(ana.id)).toMatch(new RegExp(`^member_joined:${groupId}:${caro.id}:\\d+:${ana.id}$`));
      // volver a unirse siendo miembro no duplica
      expect((await joinGroupAction(code)).ok).toBe(true);
      expect(await prisma.groupMember.count({ where: { groupId } })).toBe(2);
    });

    it("rechaza códigos inválidos o vencidos", async () => {
      const ana = await user("Ana");
      const caro = await user("Caro");
      const groupId = await groupWith(ana);
      const { code } = unwrap(await getInviteCodeAction(groupId));
      await prisma.group.update({ where: { id: groupId }, data: { inviteCodeExpiresAt: new Date(Date.now() - 1000) } });
      await as(caro);
      expect(await joinGroupAction(code)).toMatchObject({ ok: false, error: "El código no es válido o ya venció." });
      expect(await joinGroupAction("ZZZZZZZZ")).toMatchObject({ ok: false, error: "El código no es válido o ya venció." });
      expect((await joinGroupAction("123")).ok).toBe(false);
    });

    it("máximo 10 intentos de unirse por usuario cada 15 minutos", async () => {
      await as(await user("Caro"));
      for (let i = 0; i < 10; i++) expect((await joinGroupAction("ZZZZZZZZ")).ok).toBe(false);
      expect(await joinGroupAction("ZZZZZZZZ")).toMatchObject({ ok: false, error: "Demasiados intentos. Probá de nuevo en 15 minutos." });
    });

    it("un admin que se fue y vuelve entra como member", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      const { code } = unwrap(await getInviteCodeAction(groupId));
      unwrap(await setMemberRoleAction(groupId, beto.id, "admin"));
      unwrap(await leaveGroupAction(groupId));
      expect((await member(groupId, ana.id)).leftAt).not.toBeNull();
      unwrap(await joinGroupAction(code));
      expect(await member(groupId, ana.id)).toMatchObject({ role: "member", status: "accepted", leftAt: null });
    });

    it("un expulsado no puede volver con el código", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      const { code } = unwrap(await getInviteCodeAction(groupId));
      unwrap(await kickMemberAction(groupId, beto.id));
      await as(beto);
      expect(await joinGroupAction(code)).toMatchObject({ ok: false, error: "Un admin te sacó de este grupo. Pedile que te invite de nuevo." });
    });

    it("con una temporada activa entra también a la temporada", async () => {
      const ana = await user("Ana");
      const caro = await user("Caro");
      const groupId = await groupWith(ana);
      const season = await prisma.season.create({
        data: { groupId, name: "T1", startDate: localDateToDbDate("2026-01-01"), endDate: localDateToDbDate("2099-12-31") },
      });
      const { code } = unwrap(await getInviteCodeAction(groupId));
      await as(caro);
      unwrap(await joinGroupAction(code));
      expect(await prisma.seasonMember.count({ where: { seasonId: season.id, userId: caro.id } })).toBe(1);
    });
  });

  describe("salir, expulsar y roles", () => {
    it("si el dueño sale, el grupo pasa solo a otra persona", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      expect(await leaveGroupAction(groupId)).toMatchObject({ ok: true, message: "Saliste de Los Bravos. Ahora el grupo es de Beto" });
      expect(await member(groupId, beto.id)).toMatchObject({ role: "admin" });
    });

    it("si es el único miembro, al salir se borra el grupo", async () => {
      const ana = await user("Ana");
      const groupId = await groupWith(ana);
      // Sin la confirmación de borrarlo (la pantalla mostraba a alguien más), avisa y no borra nada.
      expect(await leaveGroupAction(groupId)).toMatchObject({ ok: false, error: "Quedaste como único miembro: si salís, el grupo se borra. Probá de nuevo para confirmarlo." });
      expect(await prisma.group.count({ where: { id: groupId } })).toBe(1);
      expect((await leaveGroupAction(groupId, { deleteIfAlone: true })).ok).toBe(true);
      expect(await prisma.group.count({ where: { id: groupId } })).toBe(0);
    });

    it("salir saca de las temporadas no finalizadas y recalcula", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      const open = await prisma.season.create({ data: { groupId, name: "Abierta", startDate: localDateToDbDate("2026-01-01"), endDate: localDateToDbDate("2099-01-01") } });
      const closed = await prisma.season.create({ data: { groupId, name: "Cerrada", startDate: localDateToDbDate("2025-01-01"), endDate: localDateToDbDate("2025-02-01"), finalizedAt: new Date() } });
      await prisma.seasonMember.createMany({ data: [{ seasonId: open.id, userId: beto.id }, { seasonId: closed.id, userId: beto.id }] });
      await as(beto);
      unwrap(await leaveGroupAction(groupId));
      expect((await prisma.seasonMember.findFirstOrThrow({ where: { seasonId: open.id, userId: beto.id } })).leftAt).not.toBeNull();
      expect((await prisma.seasonMember.findFirstOrThrow({ where: { seasonId: closed.id, userId: beto.id } })).leftAt).toBeNull();
      expect(await prisma.seasonStanding.findFirstOrThrow({ where: { seasonId: open.id, userId: beto.id } })).toMatchObject({ state: "left", points: 0 });
    });

    it("salir o ser expulsado después del final no toca la temporada terminada", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const groupId = await groupWith(ana, beto, caro);
      const ended = await prisma.season.create({
        data: {
          groupId, name: "Terminada sin cerrar", resultsReveal: "manual",
          startDate: localDateToDbDate("2026-01-05"), endDate: localDateToDbDate("2026-02-01"),
          members: { create: [ana, beto, caro].map((u) => ({ userId: u.id })) },
        },
      });
      await as(beto);
      unwrap(await leaveGroupAction(groupId));
      await as(ana);
      unwrap(await kickMemberAction(groupId, caro.id));
      expect(await prisma.seasonMember.count({ where: { seasonId: ended.id, leftAt: null } })).toBe(3);
    });

    it("expulsar pidiendo anular: el mensaje dice si se anuló algo", async () => {
      const [ana, beto, caro] = [await user("Ana"), await user("Beto"), await user("Caro")];
      const groupId = await groupWith(ana, beto, caro);
      const season = (start: string, end: string) =>
        prisma.season.create({ data: { groupId, name: "T", startDate: localDateToDbDate(start), endDate: localDateToDbDate(end), members: { create: [{ userId: beto.id }, { userId: caro.id }] } } });
      await season("2026-01-05", "2026-02-01"); // terminada sin cerrar
      await season("2098-01-01", "2099-01-01"); // por empezar
      expect(await kickMemberAction(groupId, beto.id, { disqualify: true })).toMatchObject({ ok: true, message: "Expulsaste a Beto. No había puntos en juego para anular" });
      expect(await prisma.seasonMember.count({ where: { disqualifiedAt: { not: null } } })).toBe(0);
      await season("2026-01-05", "2098-12-31"); // en juego
      expect(await kickMemberAction(groupId, caro.id, { disqualify: true })).toMatchObject({ ok: true, message: "Expulsaste a Caro y anulaste sus puntos" });
    });

    it("solo un admin expulsa, y no a sí mismo; marca removed y saca de temporadas activas", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const groupId = await groupWith(ana, beto, caro);
      const season = await prisma.season.create({ data: { groupId, name: "T", startDate: localDateToDbDate("2026-01-01"), endDate: localDateToDbDate("2099-01-01") } });
      await prisma.seasonMember.create({ data: { seasonId: season.id, userId: beto.id } });

      await as(caro);
      expect(await kickMemberAction(groupId, beto.id)).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
      await as(ana);
      expect(await kickMemberAction(groupId, ana.id)).toMatchObject({ ok: false, error: "No podés expulsarte a vos mismo." });
      unwrap(await kickMemberAction(groupId, beto.id));
      const m = await member(groupId, beto.id);
      expect(m.status).toBe("removed");
      expect(m.leftAt).not.toBeNull();
      expect((await prisma.seasonMember.findFirstOrThrow({ where: { seasonId: season.id, userId: beto.id } })).leftAt).not.toBeNull();
      await expect(getGroupForMember(groupId, beto.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect((await kickMemberAction(groupId, beto.id)).ok).toBe(false); // ya no es miembro
    });

    it("roles: un admin nombra admins, solo el dueño los saca, y al dueño no lo baja nadie", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const groupId = await groupWith(ana, beto, caro);
      const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };
      unwrap(await setMemberRoleAction(groupId, beto.id, "admin"));
      await as(caro);
      expect(await setMemberRoleAction(groupId, caro.id, "admin")).toMatchObject(DENIED);
      await as(beto);
      unwrap(await setMemberRoleAction(groupId, caro.id, "admin"));
      expect(await setMemberRoleAction(groupId, caro.id, "member")).toMatchObject(DENIED);
      expect(await setMemberRoleAction(groupId, ana.id, "member")).toMatchObject(DENIED);
      await as(ana);
      expect(await setMemberRoleAction(groupId, ana.id, "member")).toMatchObject(DENIED);
      unwrap(await setMemberRoleAction(groupId, caro.id, "member"));
      expect((await member(groupId, caro.id)).role).toBe("member");
    });

    it("un admin deja de serlo solo: sigue en el grupo como miembro, sin notificar a nadie", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      unwrap(await setMemberRoleAction(groupId, beto.id, "admin"));
      await as(beto);
      expect(await setMemberRoleAction(groupId, beto.id, "member")).toMatchObject({ ok: true, message: "Ya no sos admin" });
      expect(await member(groupId, beto.id)).toMatchObject({ role: "member", status: "accepted", leftAt: null });
      expect((await getGroupForMember(groupId, beto.id)).myRole).toBe("member");
      expect(notify).not.toHaveBeenCalled(); // igual que cuando se lo saca el dueño
      // Ya no puede deshacerlo solo.
      expect((await setMemberRoleAction(groupId, beto.id, "admin")).ok).toBe(false);
      expect((await member(groupId, beto.id)).role).toBe("member");
    });

    it("no deja de ser admin quien no lo es, el dueño, un admin de otro grupo ni el único que queda", async () => {
      const [ana, beto, caro] = [await user("Ana"), await user("Beto"), await user("Caro")];
      const groupId = await groupWith(ana, beto);
      const otherId = await groupWith(caro, beto);
      unwrap(await setMemberRoleAction(otherId, beto.id, "admin"));
      const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };

      expect(await setMemberRoleAction(otherId, caro.id, "member")).toMatchObject(DENIED); // dueño
      expect((await member(otherId, caro.id)).role).toBe("admin");
      await as(beto); // admin en el otro grupo, miembro en este
      expect(await setMemberRoleAction(groupId, beto.id, "member")).toMatchObject(DENIED);
      expect((await member(otherId, beto.id)).role).toBe("admin");
      await as(caro); // ni siquiera está en este grupo
      expect((await setMemberRoleAction(groupId, caro.id, "member")).ok).toBe(false);
      expect((await setMemberRoleAction(groupId, ana.id, "member")).ok).toBe(false);
      expect((await member(groupId, ana.id)).role).toBe("admin");

      // Un grupo viejo sin dueño cargado: siempre queda al menos un admin.
      await prisma.group.update({ where: { id: groupId }, data: { ownerId: null } });
      await as(ana);
      expect(await setMemberRoleAction(groupId, ana.id, "member")).toMatchObject({ ok: false, error: "Tiene que quedar al menos un admin." });
      expect((await member(groupId, ana.id)).role).toBe("admin");
    });

    it("pasar el grupo: solo el dueño, a un miembro vigente; queda como admin y se notifica una vez", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const zoe = await user("Zoe");
      const groupId = await groupWith(ana, beto, caro);
      await as(beto);
      expect(await transferGroupOwnershipAction(groupId, beto.id)).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
      await as(ana);
      expect(await transferGroupOwnershipAction(groupId, zoe.id)).toMatchObject({ ok: false, error: "Esa persona ya no es miembro del grupo." });
      expect(await transferGroupOwnershipAction(groupId, ana.id)).toMatchObject({ ok: false, error: "El grupo ya es tuyo." });
      expect(await transferGroupOwnershipAction(groupId, beto.id)).toMatchObject({ ok: true, message: "Ahora el grupo es de Beto" });
      expect((await prisma.group.findUniqueOrThrow({ where: { id: groupId } })).ownerId).toBe(beto.id);
      expect((await member(groupId, beto.id)).role).toBe("admin");
      expect((await member(groupId, ana.id)).role).toBe("admin");
      expect(notify).toHaveBeenCalledTimes(1);
      const arg = vi.mocked(notify).mock.calls[0][0];
      expect(arg).toMatchObject({ type: "group_owner_changed", actorId: ana.id, groupId, data: { newOwnerId: beto.id, newOwnerName: "Beto" } });
      expect([...arg.recipientIds].sort()).toEqual([beto.id, caro.id].sort());
      expect(await deleteGroupAction(groupId, "Los Bravos")).toMatchObject({ ok: false }); // ya no es suyo
    });
  });

  describe("getGroupForMember", () => {
    it("no devuelve inviteCode ni emails", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const groupId = await groupWith(ana, beto);
      await getInviteCodeAction(groupId);
      const dto = await getGroupForMember(groupId, beto.id);
      const json = JSON.stringify(dto);
      expect(json).not.toContain("@private.com");
      expect(json).not.toMatch(/inviteCode/i);
      expect(dto).toMatchObject({ id: groupId, name: "Los Bravos", description: "Desc", myRole: "member", ownerId: ana.id, membersCanInvite: true });
      expect(dto.members.map((m) => [m.name, m.role])).toEqual([
        ["Ana", "admin"],
        ["Beto", "member"],
      ]);
      expect(Object.keys(dto.members[0]).sort()).toEqual(["joinedAt", "name", "photoUrl", "role", "userId"]);
    });

    it("requireGroupOwner: solo el dueño", async () => {
      const ana = await user("Ana");
      const beto = await user("Beto");
      const caro = await user("Caro");
      const groupId = await groupWith(ana, beto, caro);
      await prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: beto.id } }, data: { role: "admin" } });
      const r = await requireGroupOwner(groupId);
      expect(r.user.id).toBe(ana.id);
      expect(r.member).toMatchObject({ groupId, userId: ana.id, role: "admin" });
      for (const u of [beto, caro]) {
        await as(u);
        await expect(requireGroupOwner(groupId)).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
    });

    it("un no miembro recibe NOT_FOUND", async () => {
      const ana = await user("Ana");
      const zoe = await user("Zoe");
      const groupId = await groupWith(ana);
      await expect(getGroupForMember(groupId, zoe.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });
});

it("cambiar la zona con una temporada en curso le avisa al grupo; guardar la misma zona, no", async () => {
  const { users, group } = await blindSeason("all");
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  try {
    const base = { name: "Los Bravos", description: null, photoUrl: null };
    await updateGroup(group.id, { ...base, timezone: BLIND_TZ }, users.flor.id);
    expect(await prisma.notification.count()).toBe(0);
    await updateGroup(group.id, { ...base, timezone: "Europe/Madrid" }, users.flor.id);
    const sent = await prisma.notification.findMany({ where: { type: "season_rules_changed" }, select: { recipientId: true, data: true } });
    expect(sent.map((n) => n.recipientId).sort()).toEqual([users.nacho.id, users.fede.id, users.maca.id, users.leo.id].sort());
    expect(sent[0].data).toMatchObject({ reason: "timezone", seasonName: "Verano" });
  } finally {
    vi.useRealTimers();
  }
});
