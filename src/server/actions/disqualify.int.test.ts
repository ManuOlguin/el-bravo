import type { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate } from "@/src/lib/time";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/notifications", async (orig) => ({
  ...(await orig<typeof import("@/src/server/notifications")>()),
  notify: vi.fn(async () => []),
}));

import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { notify } from "@/src/server/notifications";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { standingsView } from "@/src/server/seasons/visibility";
import { disqualifyMemberAction, kickMemberAction, previewDisqualificationAction, previewUndoDisqualificationAction, undoDisqualificationAction } from "./groups";

type U = { id: string; email: string };
const as = async (u: U) => void cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };

async function seed(published: boolean, opened = true) {
  const mk = (name: string) => prisma.user.create({ data: { email: `${name.toLowerCase()}@x.com`, passwordHash: "x", name } });
  const [owner, admin, admin2, member] = [await mk("Owner"), await mk("Admin"), await mk("Admin2"), await mk("Member")];
  const g = await prisma.group.create({
    data: {
      name: "G", ownerId: owner.id,
      members: {
        create: [
          { userId: owner.id, role: "admin" },
          { userId: admin.id, role: "admin" },
          { userId: admin2.id, role: "admin" },
          { userId: member.id, role: "member" },
        ],
      },
    },
  });
  const at = new Date("2026-02-02T12:00:00Z");
  const s = await prisma.season.create({
    data: {
      groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-01-05"), endDate: localDateToDbDate("2026-02-01"),
      finalizedAt: at, resultsPublishedAt: published ? at : null, resultsOpenedAt: opened ? at : null,
      members: { create: [owner, admin, admin2, member].map((u) => ({ userId: u.id })) },
    },
  });
  return { owner, admin, admin2, member, s };
}
const isOut = async (seasonId: string, userId: string) =>
  !!(await prisma.seasonMember.findUniqueOrThrow({ where: { seasonId_userId: { seasonId, userId } } })).disqualifiedAt;

beforeEach(async () => {
  await resetDb();
  resetNextMocks();
  vi.mocked(notify).mockClear();
});

describe("descalificar con la temporada cerrada: quién puede", () => {
  it("sellada, la vista previa no muestra la tabla ni al dueño; abierta, sí", async () => {
    const { owner, admin, member, s } = await seed(false, false);
    const sealed = { ok: false, error: 'Primero tocá "Ver los resultados".' };
    for (const who of [owner, admin]) {
      await as(who);
      expect(await previewDisqualificationAction(s.id, member.id)).toEqual(sealed);
    }
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: null } }); // terminada y sin cerrar
    expect(await previewDisqualificationAction(s.id, member.id)).toEqual(sealed);
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: new Date(), resultsOpenedAt: new Date() } });
    expect(await previewDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
  });

  it("a una cuenta eliminada la nombra así, y no le avisa", async () => {
    const { owner, member, s } = await seed(true);
    await prisma.user.update({ where: { id: member.id }, data: { name: null, isActive: false, deletedAt: new Date() } });
    await as(owner);
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true, message: "Anulaste los puntos de Cuenta eliminada" });
    expect(vi.mocked(notify).mock.calls[0][0].data).toMatchObject({ kind: "member_disqualified", name: "Cuenta eliminada" });
    vi.mocked(notify).mockClear();
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true, message: "Le devolviste los puntos a Cuenta eliminada" });
    expect(notify).not.toHaveBeenCalled();
  });

  it("antes de publicar: cualquier admin a un miembro, con notificación al grupo; a un admin, no", async () => {
    const { owner, admin, admin2, member, s } = await seed(false);
    await as(member);
    expect(await previewDisqualificationAction(s.id, admin.id)).toMatchObject(DENIED);
    await as(admin);
    expect(await disqualifyMemberAction(s.id, admin2.id)).toMatchObject(DENIED);
    expect(await disqualifyMemberAction(s.id, owner.id)).toMatchObject(DENIED);
    expect(await previewDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
    expect(await isOut(s.id, member.id)).toBe(false);
    expect(notify).not.toHaveBeenCalled();
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true, message: "Anulaste los puntos de Member" });
    expect(await isOut(s.id, member.id)).toBe(true);
    const n = vi.mocked(notify).mock.calls[0][0];
    expect(n).toMatchObject({ type: "season_rules_changed", actorId: admin.id, seasonId: s.id, data: { kind: "member_disqualified", userId: member.id, name: "Member" } });
    expect([...n.recipientIds].sort()).toEqual([owner.id, admin2.id, member.id].sort());
    expect(await previewUndoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true, data: { awards: [] } });
    expect(await isOut(s.id, member.id)).toBe(true);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true, message: "Le devolviste los puntos a Member" });
    expect(await isOut(s.id, member.id)).toBe(false);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(vi.mocked(notify).mock.calls[1][0]).toMatchObject({
      recipientIds: [member.id], type: "season_rules_changed", actorId: admin.id, seasonId: s.id,
      data: { kind: "member_restored", userId: member.id, name: "Member", outside: false },
    });
  });

  it("después de publicar: solo el dueño, también para revertir", async () => {
    const { owner, admin, member, s } = await seed(true);
    await as(admin);
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject(DENIED);
    await as(owner);
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true });
    await as(admin);
    expect(await previewUndoDisqualificationAction(s.id, member.id)).toMatchObject(DENIED);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject(DENIED);
    await as(owner);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
  });

  it("lo que anuló el dueño de hoy lo devuelve solo el dueño; lo que anuló otro admin, cualquiera", async () => {
    const { owner, admin, admin2, member, s } = await seed(false);
    const restorable = async (viewer: U) => (await standingsView({ seasonId: s.id, viewerId: viewer.id })).inactive.map((r) => r.annulledByOwner);
    await as(owner);
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true });
    expect(await restorable(admin)).toEqual([true]);
    await as(admin);
    expect(await previewUndoDisqualificationAction(s.id, member.id)).toMatchObject(DENIED);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject(DENIED);
    expect(await isOut(s.id, member.id)).toBe(true);
    await as(owner);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });

    await as(admin);
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true });
    expect(await restorable(admin2)).toEqual([undefined]);
    await as(admin2);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });

    // Cambia el dueño: cuenta quién lo es hoy, para los dos lados.
    await as(owner);
    await disqualifyMemberAction(s.id, member.id);
    await prisma.group.update({ where: { id: s.groupId }, data: { ownerId: admin2.id } });
    expect(await restorable(admin)).toEqual([undefined]);
    await as(admin);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
    await disqualifyMemberAction(s.id, member.id);
    await prisma.group.update({ where: { id: s.groupId }, data: { ownerId: admin.id } });
    await as(admin2);
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject(DENIED);
  });

  it("si te devolvés los puntos a vos mismo, no te llega nada", async () => {
    const { owner, s } = await seed(true);
    await as(owner);
    await disqualifyMemberAction(s.id, owner.id);
    vi.mocked(notify).mockClear();
    expect(await undoDisqualificationAction(s.id, owner.id)).toMatchObject({ ok: true });
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("devolver los puntos con la temporada en curso", () => {
  const DAY = 86_400_000;
  async function kicked() {
    const { owner, admin, member, s: closed } = await seed(false);
    const { groupId } = closed;
    const gym = await prisma.activityCategory.create({ data: { slug: "strength", name: "Gimnasio" } });
    const s = await prisma.season.create({
      data: {
        groupId, name: "En curso", startDate: new Date(Date.now() - 14 * DAY), endDate: new Date(Date.now() + 14 * DAY),
        categories: { create: [{ activityCategoryId: gym.id, weight: 1 }] },
      },
    });
    const startedAt = new Date(Date.now() - 10 * DAY);
    await prisma.activity.create({ data: { userId: member.id, activityCategoryId: gym.id, startedAt, durationMinutes: 45, createdAt: startedAt } });
    await as(admin);
    expect(await kickMemberAction(groupId, member.id, { disqualify: true })).toMatchObject({ ok: true });
    expect(await getInactiveStandings(s.id)).toMatchObject([{ userId: member.id, state: "disqualified", points: 0 }]);
    vi.mocked(notify).mockClear();
    return { owner, admin, member, groupId, s };
  }

  it("sigue fuera del grupo: queda como «Se fue», con sus puntos, y le llega", async () => {
    const { admin, member, s } = await kicked();
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
    expect(await getInactiveStandings(s.id)).toMatchObject([{ userId: member.id, state: "left", points: 23 }]);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({ recipientIds: [member.id], actorId: admin.id, data: { kind: "member_restored", outside: true } });
  });

  it("volvió al grupo: compite otra vez", async () => {
    const { member, groupId, s } = await kicked();
    await prisma.groupMember.updateMany({ where: { groupId, userId: member.id }, data: { leftAt: null, status: "accepted" } });
    expect(await undoDisqualificationAction(s.id, member.id)).toMatchObject({ ok: true });
    expect(await getInactiveStandings(s.id)).toEqual([]);
    expect((await getSeasonStandings(s.id))[0]).toMatchObject({ userId: member.id, rank: 1, points: 23 });
  });
});

describe("el permiso se revisa de nuevo con el grupo y la temporada bloqueados", () => {
  /** Corre la acción mientras otra transacción cambia algo del grupo, y la suelta recién después. */
  async function during<T>(groupId: string, change: (tx: Prisma.TransactionClient) => Promise<unknown>, action: () => Promise<T>): Promise<T> {
    let running!: Promise<T>;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`Group\` WHERE id = ${groupId} FOR UPDATE`;
      running = action();
      await new Promise((r) => setTimeout(r, 400)); // ya leyó el permiso viejo y espera el bloqueo
      await change(tx);
    });
    return running;
  }

  it("le sacan el admin, publican o cambia el dueño en el medio: no anula ni devuelve", async () => {
    const { owner, admin, member, s } = await seed(false);
    const key = (userId: string) => ({ groupId_userId: { groupId: s.groupId, userId } });
    await as(admin);
    const demoted = await during(s.groupId, (tx) => tx.groupMember.update({ where: key(admin.id), data: { role: "member" } }), () => disqualifyMemberAction(s.id, member.id));
    expect(demoted).toMatchObject(DENIED);
    expect(await isOut(s.id, member.id)).toBe(false);

    await prisma.groupMember.update({ where: key(admin.id), data: { role: "admin" } });
    expect(await disqualifyMemberAction(s.id, member.id)).toMatchObject({ ok: true });
    const published = await during(s.groupId, (tx) => tx.season.update({ where: { id: s.id }, data: { resultsPublishedAt: new Date() } }), () => undoDisqualificationAction(s.id, member.id));
    expect(published).toMatchObject(DENIED);
    expect(await isOut(s.id, member.id)).toBe(true);

    await as(owner);
    const handed = await during(s.groupId, (tx) => tx.group.update({ where: { id: s.groupId }, data: { ownerId: admin.id } }), () => undoDisqualificationAction(s.id, member.id));
    expect(handed).toMatchObject(DENIED);
    expect(await isOut(s.id, member.id)).toBe(true);
  });
});
