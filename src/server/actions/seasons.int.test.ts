import type { Prisma } from "@prisma/client";
import { beforeAll, describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { addDays, localDateOf, localDateToDbDate, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// Sesión inyectada: misma lógica de permisos que dal.ts, pero el usuario sale de `session.user`.
const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string; name: string | null; photoUrl: string | null; timezone: string } }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  const { membershipRole } = await import("@/src/server/auth/policies");
  const { prisma } = await import("@/src/lib/db");
  const getSession = async () => session.user;
  const requireUser = async () => {
    if (!session.user) throw new AuthError("UNAUTHENTICATED");
    return session.user;
  };
  const requireGroupMember = async (groupId: string) => {
    const user = await requireUser();
    const m = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId: user.id } }, select: { role: true, status: true, leftAt: true } });
    const role = membershipRole(m);
    if (!role) throw new AuthError(m ? "FORBIDDEN" : "NOT_FOUND");
    return { user, role };
  };
  const requireGroupAdmin = async (groupId: string) => {
    const { user, role } = await requireGroupMember(groupId);
    if (role !== "admin") throw new AuthError("FORBIDDEN");
    return user;
  };
  const requireGroupOwner = async (groupId: string) => {
    const user = await requireGroupAdmin(groupId);
    const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { ownerId: true } });
    if (g.ownerId !== user.id) throw new AuthError("FORBIDDEN");
    const member = await prisma.groupMember.findUniqueOrThrow({ where: { groupId_userId: { groupId, userId: user.id } } });
    return { user, member };
  };
  return { AuthError, getSession, requireUser, requireGroupMember, requireGroupAdmin, requireGroupOwner, requirePageUser: requireUser };
});

import { revalidatePath } from "next/cache";
import {
  createSeasonAction, updateSeasonAction, deleteSeasonAction,
  finalizeSeasonAction, openSeasonResultsAction, publishSeasonResultsAction, requestResultsPdfAction, reopenSeasonAction,
} from "./seasons";
import { emitRecentlyPublishedSeasons } from "@/src/server/notifications/emit";
import { finalizeDueSeasons, finalizeSeasonIfDue } from "@/src/server/seasons/lifecycle";
import type { SeasonInput } from "@/src/schemas/season";

const TZ = "America/Argentina/Buenos_Aires";
const today = localDateOf(new Date(), TZ);

async function setup() {
  const admin = await prisma.user.create({ data: { email: "admin@x.com", passwordHash: "x", name: "Admin" } });
  const member = await prisma.user.create({ data: { email: "m@x.com", passwordHash: "x", name: "Miembro" } });
  const second = await prisma.user.create({ data: { email: "second@x.com", passwordHash: "x", name: "Segunda" } });
  const outsider = await prisma.user.create({ data: { email: "o@x.com", passwordHash: "x", name: "Afuera" } });
  const gym = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gym" } });
  const group = await prisma.group.create({
    data: {
      name: "G", timezone: TZ, ownerId: admin.id,
      members: { create: [{ userId: admin.id, role: "admin" }, { userId: second.id, role: "admin" }, { userId: member.id, role: "member" }] },
    },
  });
  return { admin, second, member, outsider, gym, group };
}
const as = (u: { id: string; email: string; name: string | null }) => {
  session.user = { id: u.id, email: u.email, name: u.name, photoUrl: null, timezone: TZ };
};
const input = (groupId: string, catId: string, o: Partial<SeasonInput> = {}): SeasonInput => ({
  groupId, name: "Temporada", description: null, startDate: addDays(today, -14), endDate: addDays(today, 14), weeklyGoal: 3,
  minDailyMinutes: 20, categories: [{ activityCategoryId: catId, weight: 1 }], awards: [], ...o,
});
const seasonRow = (groupId: string, catId: string, start: string, end: string, o: { resultsReveal?: "auto" | "manual"; members?: string[]; name?: string } = {}) =>
  prisma.season.create({
    data: {
      groupId, name: o.name ?? "Vieja", startDate: localDateToDbDate(start), endDate: localDateToDbDate(end), resultsReveal: o.resultsReveal ?? "auto",
      categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      members: { create: (o.members ?? []).map((userId) => ({ userId })) },
    },
  });
const act = (userId: string, catId: string, date: string, minutes = 45) =>
  prisma.activity.create({ data: { userId, activityCategoryId: catId, startedAt: zonedToUtc(date, "12:00", TZ), durationMinutes: minutes } });

beforeEach(async () => {
  await resetDb();
  session.user = null;
  vi.mocked(revalidatePath).mockClear();
});

describe("createSeasonAction", () => {
  it("el admin crea: entra todo el grupo, se guardan categorías/premios y se recalcula", async () => {
    const { admin, second, member, gym, group } = await setup();
    as(admin);
    await act(admin.id, gym.id, addDays(today, -1));
    const r = await createSeasonAction(input(group.id, gym.id, { awards: [{ awardType: "most_days", bonusPoints: 15 }] }));
    expect(r).toMatchObject({ ok: true, message: "Creaste Temporada" });
    const seasonId = r.ok ? r.data.seasonId : "";
    const s = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, include: { members: true, categories: true, awards: true, standings: true } });
    expect(s.members.map((m) => m.userId).sort()).toEqual([admin.id, second.id, member.id].sort());
    expect(s.categories.map((c) => [c.activityCategoryId, Number(c.weight)])).toEqual([[gym.id, 1]]);
    expect(s.awards.map((a) => [a.awardType, a.bonusPoints])).toEqual([["most_days", 15]]);
    expect(s.standings.map((x) => [x.userId, x.points]).sort()).toEqual([[admin.id, 23], [second.id, 0], [member.id, 0]].sort());
    expect(revalidatePath).toHaveBeenCalledWith(`/group/${group.id}`);
  });

  it("valida permisos y sesión", async () => {
    const { member, outsider, gym, group } = await setup();
    expect(await createSeasonAction(input(group.id, gym.id))).toEqual({ ok: false, error: "Tenés que iniciar sesión." });
    as(member);
    expect(await createSeasonAction(input(group.id, gym.id))).toEqual({ ok: false, error: "No tenés permiso para hacer esto." });
    as(outsider);
    expect((await createSeasonAction(input(group.id, gym.id))).ok).toBe(false);
    expect(await prisma.season.count()).toBe(0);
  });

  it("devuelve fieldErrors con input inválido", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction({ ...input(group.id, gym.id), name: "", weeklyGoal: 9 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors ?? {})).toEqual(expect.arrayContaining(["name", "weeklyGoal"]));
  });

  it("no permite temporadas superpuestas en el grupo (contiguas sí)", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    await seasonRow(group.id, gym.id, addDays(today, 10), addDays(today, 40), { name: "Diciembre" });
    expect(await createSeasonAction(input(group.id, gym.id))).toEqual({ ok: false, error: 'Las fechas se superponen con la temporada "Diciembre"' });
    expect((await createSeasonAction(input(group.id, gym.id, { endDate: addDays(today, 9) }))).ok).toBe(true);
  });

  it("rechaza categorías inexistentes", async () => {
    const { admin, group } = await setup();
    as(admin);
    expect(await createSeasonAction(input(group.id, "nope"))).toEqual({ ok: false, error: "Algún tipo de actividad no es válido" });
  });
});

describe("updateSeasonAction", () => {
  it("recalcula con las reglas nuevas y conserva las reglas avanzadas si no vienen", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id, { weeklyGoal: 3, rules: { dayBasePoints: 10, timePointsFactor: 10, timeCurveMinutes: 30, maxDailyMinutes: 240, weeklyGoalBonus: 30, streakBonusStep: 5, streakBonusCap: 25, activeStreakBonusStep: 2, activeStreakBonusCap: 10 } }));
    const seasonId = r.ok ? r.data.seasonId : "";
    // Dos días de la semana pasada (semana completa dentro de la temporada).
    const lastMonday = addDays(today, -7 - ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
    await act(admin.id, gym.id, lastMonday);
    await act(admin.id, gym.id, addDays(lastMonday, 1));

    expect(await updateSeasonAction(seasonId, input(group.id, gym.id, { weeklyGoal: 2 }))).toMatchObject({ ok: true });
    const s = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, include: { standings: true } });
    expect(s.weeklyGoal).toBe(2);
    expect(s.weeklyGoalBonus).toBe(30);
    expect(s.standings.find((x) => x.userId === admin.id)!.points).toBe(2 * 23 + 30);
  });

  it("no permite superponer con otra temporada ni editar una finalizada", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const other = await seasonRow(group.id, gym.id, addDays(today, 30), addDays(today, 60), { name: "Otra" });
    const r = await createSeasonAction(input(group.id, gym.id));
    const seasonId = r.ok ? r.data.seasonId : "";
    expect(await updateSeasonAction(seasonId, input(group.id, gym.id, { endDate: addDays(today, 30) }))).toEqual({ ok: false, error: 'Las fechas se superponen con la temporada "Otra"' });
    expect((await updateSeasonAction(seasonId, input(group.id, gym.id, { name: "Renombrada" }))).ok).toBe(true);

    await prisma.season.update({ where: { id: other.id }, data: { finalizedAt: new Date() } });
    expect(await updateSeasonAction(other.id, input(group.id, gym.id, { startDate: addDays(today, 30), endDate: addDays(today, 60) }))).toEqual({
      ok: false, error: "La temporada está finalizada. Reabrila para editarla.",
    });
  });

  it("un miembro no puede editar", async () => {
    const { admin, member, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id));
    as(member);
    expect(await updateSeasonAction(r.ok ? r.data.seasonId : "", input(group.id, gym.id))).toEqual({ ok: false, error: "No tenés permiso para hacer esto." });
  });
});

describe("borrar y editar fechas", () => {
  it("sin empezar la borra cualquier admin; empezada o terminada, solo el dueño", async () => {
    const { admin, second, member, gym, group } = await setup();
    const next = await seasonRow(group.id, gym.id, addDays(today, 30), addDays(today, 60));
    const live = await seasonRow(group.id, gym.id, addDays(today, -5), addDays(today, 5), { name: "En curso" });
    as(member);
    expect((await deleteSeasonAction(next.id)).ok).toBe(false);
    as(second);
    expect((await deleteSeasonAction(live.id)).ok).toBe(false);
    expect((await deleteSeasonAction(next.id)).ok).toBe(true);
    as(admin);
    expect((await deleteSeasonAction(live.id)).ok).toBe(true);
    expect(await deleteSeasonAction("no-existe")).toEqual({ ok: false, error: "No encontramos lo que buscabas." });
  });

  it("empezada: el inicio no se mueve", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const s = await seasonRow(group.id, gym.id, addDays(today, -14), addDays(today, 14));
    expect(await updateSeasonAction(s.id, input(group.id, gym.id, { startDate: addDays(today, 1) }))).toEqual({ ok: false, error: "Ya empezó: la fecha de inicio no se puede cambiar." });
  });

  it("terminada y sin cerrar: las reglas las cambia solo el dueño; en curso, cualquier admin", async () => {
    const { admin, second, gym, group } = await setup();
    const over = { startDate: addDays(today, -30), endDate: addDays(today, -15) };
    const ended = await seasonRow(group.id, gym.id, over.startDate, over.endDate, { resultsReveal: "manual", name: "Terminada" });
    const live = await seasonRow(group.id, gym.id, addDays(today, -14), today, { name: "En curso" }); // hoy es el último día
    const goalOf = async (id: string) => (await prisma.season.findUniqueOrThrow({ where: { id } })).weeklyGoal;
    as(second);
    expect(await updateSeasonAction(ended.id, input(group.id, gym.id, { ...over, weeklyGoal: 5 }))).toEqual({ ok: false, error: "No tenés permiso para hacer esto." });
    expect(await goalOf(ended.id)).toBe(3);
    expect(await prisma.notification.count()).toBe(0);
    expect((await updateSeasonAction(live.id, input(group.id, gym.id, { endDate: today, weeklyGoal: 4 }))).ok).toBe(true);
    expect(await goalOf(live.id)).toBe(4);
    as(admin);
    expect((await updateSeasonAction(ended.id, input(group.id, gym.id, { ...over, weeklyGoal: 5 }))).ok).toBe(true);
    expect(await goalOf(ended.id)).toBe(5);
  });

  it("terminada: volver a ponerla en juego corriendo el final es cosa del dueño", async () => {
    const { admin, second, gym, group } = await setup();
    const s = await seasonRow(group.id, gym.id, addDays(today, -14), addDays(today, -1), { resultsReveal: "manual" });
    as(second);
    expect((await updateSeasonAction(s.id, input(group.id, gym.id))).ok).toBe(false);
    as(admin);
    expect((await updateSeasonAction(s.id, input(group.id, gym.id))).ok).toBe(true);
  });
});

describe("finalizar / publicar / reabrir", () => {
  it("auto publica al finalizar; manual espera a publicar", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const auto = await seasonRow(group.id, gym.id, addDays(today, -60), addDays(today, -40), { members: [admin.id] });
    const manual = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -10), { resultsReveal: "manual", members: [admin.id] });

    expect(await finalizeSeasonAction(auto.id)).toMatchObject({ ok: true });
    expect(await finalizeSeasonAction(manual.id)).toMatchObject({ ok: true });
    const [a, m] = await Promise.all([auto, manual].map((s) => prisma.season.findUniqueOrThrow({ where: { id: s.id } })));
    expect(a.finalizedAt && a.resultsPublishedAt).toBeTruthy();
    expect(m.finalizedAt).not.toBeNull();
    expect(m.resultsPublishedAt).toBeNull();

    expect(await publishSeasonResultsAction(manual.id)).toMatchObject({ ok: true });
    expect((await prisma.season.findUniqueOrThrow({ where: { id: manual.id } })).resultsPublishedAt).not.toBeNull();
  });

  it("publicar da las insignias de temporada, cerrar sin publicar no, y reabrir las saca", async () => {
    const { admin, member, gym, group } = await setup();
    await prisma.badge.create({ data: { code: "CAMPEON", name: "Campeón", description: "Temporadas que ganaste.", metric: "season_titles", levels: { create: [{ level: 1, threshold: 1 }] } } });
    as(admin);
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -10), { resultsReveal: "manual", members: [admin.id, member.id] });
    await act(member.id, gym.id, addDays(today, -20));
    await act(member.id, gym.id, addDays(today, -19));
    await act(admin.id, gym.id, addDays(today, -20));
    const won = async () => (await prisma.userBadge.findMany({ where: { level: 1 }, select: { userId: true } })).map((b) => b.userId);

    expect(await finalizeSeasonAction(s.id)).toMatchObject({ ok: true });
    expect(await won()).toEqual([]);
    expect(await publishSeasonResultsAction(s.id)).toMatchObject({ ok: true });
    expect(await won()).toEqual([member.id]);
    expect(await reopenSeasonAction(s.id)).toMatchObject({ ok: true });
    expect(await won()).toEqual([]);
  });

  it("no finaliza una temporada que no empezó ni publica una sin finalizar", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const up = await seasonRow(group.id, gym.id, addDays(today, 10), addDays(today, 40));
    expect(await finalizeSeasonAction(up.id)).toEqual({ ok: false, error: "La temporada todavía no empezó" });
    expect(await publishSeasonResultsAction(up.id)).toEqual({ ok: false, error: "La temporada todavía no terminó" });
  });

  it("reabrir borra ganadores y premios y permite editar", async () => {
    const { admin, second, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id, { awards: [{ awardType: "most_days", bonusPoints: 10 }] }));
    const seasonId = r.ok ? r.data.seasonId : "";
    await act(admin.id, gym.id, addDays(today, -1));
    await finalizeSeasonAction(seasonId);
    expect(await prisma.seasonAwardWinner.count()).toBe(1);
    expect((await prisma.seasonStanding.findFirstOrThrow({ where: { seasonId, userId: admin.id } })).points).toBe(33);

    as(second);
    expect((await reopenSeasonAction(seasonId)).ok).toBe(false);
    as(admin);
    expect(await reopenSeasonAction(seasonId)).toMatchObject({ ok: true });
    const s = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, include: { standings: true } });
    expect(s.finalizedAt).toBeNull();
    expect(s).toMatchObject({ resultsPublishedAt: null, resultsOpenedAt: null, resultsOpenedById: null, resultsDelivery: null, resultsPdfNonce: null, resultsReveal: "manual" });
    expect(await prisma.seasonAwardWinner.count()).toBe(0);
    expect(await prisma.scoreEntry.count({ where: { kind: "award" } })).toBe(0);
    expect(s.standings.find((x) => x.userId === admin.id)!.points).toBe(23);
    expect((await updateSeasonAction(seasonId, input(group.id, gym.id, { name: "Otra vez" }))).ok).toBe(true);
  });
});

describe("finalización automática (página + cron)", () => {
  it("finalizeSeasonIfDue (respaldo de las páginas) solo finaliza temporadas terminadas con resultsReveal auto", async () => {
    const { admin, gym, group } = await setup();
    const ended = await seasonRow(group.id, gym.id, addDays(today, -60), addDays(today, -40), { members: [admin.id] });
    const manual = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -20), { resultsReveal: "manual" });
    const active = await seasonRow(group.id, gym.id, addDays(today, -5), addDays(today, 5));
    await Promise.all([ended, manual, active].map((s) => finalizeSeasonIfDue(s.id)));
    const rows = await prisma.season.findMany({ select: { id: true, finalizedAt: true, resultsPublishedAt: true } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get(ended.id)!.finalizedAt).not.toBeNull();
    expect(byId.get(ended.id)!.resultsPublishedAt).not.toBeNull();
    expect(byId.get(manual.id)!.finalizedAt).toBeNull();
    expect(byId.get(active.id)!.finalizedAt).toBeNull();
  });

  it("finalizeDueSeasons cierra todas las terminadas y publica solo las auto; es idempotente", async () => {
    const { admin, gym, group } = await setup();
    const auto = await seasonRow(group.id, gym.id, addDays(today, -60), addDays(today, -40), { members: [admin.id] });
    const manual = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -20), { resultsReveal: "manual", members: [admin.id] });
    const live = await seasonRow(group.id, gym.id, addDays(today, -5), addDays(today, 5));
    expect((await finalizeDueSeasons()).sort()).toEqual([auto.id, manual.id].sort());
    const by = new Map((await prisma.season.findMany()).map((s) => [s.id, s]));
    expect(by.get(auto.id)!.resultsPublishedAt).not.toBeNull();
    expect(by.get(manual.id)).toMatchObject({ finalizedAt: expect.any(Date), resultsPublishedAt: null });
    expect(by.get(live.id)!.finalizedAt).toBeNull();
    expect(await finalizeDueSeasons()).toEqual([]);
  });
});

describe("modo de puntos y premios a la vista", () => {
  it("una temporada nueva no se publica sola y guarda el modo", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id, { startDate: addDays(today, 3), endDate: addDays(today, 30), pointsVisibility: "chase", showAwards: true }));
    const s = await prisma.season.findUniqueOrThrow({ where: { id: r.ok ? r.data.seasonId : "" } });
    expect(s).toMatchObject({ resultsReveal: "manual", pointsVisibility: "chase", showAwards: true, showAwardPoints: false, showAwardLeaders: false });
  });

  it("empezada, el modo no cambia; antes de empezar, sí; si no viene, queda", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const started = await seasonRow(group.id, gym.id, addDays(today, -14), addDays(today, 14));
    expect(await updateSeasonAction(started.id, input(group.id, gym.id, { pointsVisibility: "hidden" }))).toEqual({ ok: false, error: "Ya empezó: no se puede cambiar quién ve los puntos." });
    expect((await updateSeasonAction(started.id, input(group.id, gym.id))).ok).toBe(true);
    const next = await seasonRow(group.id, gym.id, addDays(today, 30), addDays(today, 60), { name: "Otra" });
    const dates = { startDate: addDays(today, 30), endDate: addDays(today, 60) };
    expect((await updateSeasonAction(next.id, input(group.id, gym.id, { ...dates, pointsVisibility: "hidden" }))).ok).toBe(true);
    expect((await prisma.season.findUniqueOrThrow({ where: { id: next.id } })).pointsVisibility).toBe("hidden");
  });

  it("una vieja que se publicaba sola deja de hacerlo si se tapan los puntos; con Todos, sigue igual", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const dates = { startDate: addDays(today, 30), endDate: addDays(today, 60) };
    const old = await seasonRow(group.id, gym.id, dates.startDate, dates.endDate); // `auto`
    const reveal = async () => (await prisma.season.findUniqueOrThrow({ where: { id: old.id } })).resultsReveal;
    await updateSeasonAction(old.id, input(group.id, gym.id, { ...dates, pointsVisibility: "all" }));
    expect(await reveal()).toBe("auto");
    await updateSeasonAction(old.id, input(group.id, gym.id, { ...dates, pointsVisibility: "chase" }));
    expect(await reveal()).toBe("manual");
  });

  it("quién va ganando no se puede con puntos tapados", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    expect((await createSeasonAction(input(group.id, gym.id, { pointsVisibility: "hidden", showAwards: true, showAwardLeaders: true }))).ok).toBe(false);
    expect(await prisma.season.count()).toBe(0);
  });
});

describe("notificaciones al grupo", () => {
  const sent = (type: "season_rules_changed" | "season_closed_early") => prisma.notification.findMany({ where: { type }, select: { recipientId: true } });

  it("cambiar una regla en curso avisa a los demás; guardar igual o renombrar, no", async () => {
    const { admin, second, member, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id));
    const id = r.ok ? r.data.seasonId : "";
    await updateSeasonAction(id, input(group.id, gym.id, { name: "Otro nombre", description: "Hola" }));
    expect(await sent("season_rules_changed")).toEqual([]);
    await updateSeasonAction(id, input(group.id, gym.id, { weeklyGoal: 4 }));
    expect((await sent("season_rules_changed")).map((n) => n.recipientId).sort()).toEqual([second.id, member.id].sort());
    expect(await sent("season_closed_early")).toEqual([]);
  });

  it("terminada y sin cerrar: cambiar una regla o el final también avisa", async () => {
    const { admin, second, member, gym, group } = await setup();
    as(admin);
    const dates = { startDate: addDays(today, -14), endDate: addDays(today, -1) };
    const s = await seasonRow(group.id, gym.id, dates.startDate, dates.endDate, { resultsReveal: "manual" });
    expect(await updateSeasonAction(s.id, input(group.id, gym.id, { ...dates, weeklyGoal: 5 }))).toMatchObject({ ok: true, message: "Guardaste los cambios. Le llegó una notificación al grupo" });
    expect((await sent("season_rules_changed")).map((n) => n.recipientId).sort()).toEqual([second.id, member.id].sort());
    await updateSeasonAction(s.id, input(group.id, gym.id, { ...dates, weeklyGoal: 5, endDate: addDays(today, -3) }));
    expect(await sent("season_rules_changed")).toHaveLength(4);
    expect(await sent("season_closed_early")).toEqual([]);
  });

  it("reabrir avisa, y publicar otra vez también", async () => {
    const { admin, second, member, gym, group } = await setup();
    as(admin);
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -1), { resultsReveal: "manual", members: [admin.id] });
    const published = () => prisma.notification.count({ where: { type: "season_results_published", recipientId: member.id } });
    await finalizeSeasonAction(s.id);
    await publishSeasonResultsAction(s.id);
    await emitRecentlyPublishedSeasons();
    expect(await published()).toBe(1);
    await reopenSeasonAction(s.id);
    const reopened = await prisma.notification.findMany({ where: { type: "season_rules_changed" }, select: { recipientId: true, data: true } });
    expect(reopened.map((n) => n.recipientId).sort()).toEqual([second.id, member.id].sort());
    expect(reopened[0].data).toMatchObject({ kind: "reopened" });
    await finalizeSeasonAction(s.id);
    await publishSeasonResultsAction(s.id);
    await emitRecentlyPublishedSeasons();
    expect(await published()).toBe(2);
  });

  it("la que ya salió con la clave vieja no se repite", async () => {
    const { admin, member, gym, group } = await setup();
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -1), { members: [admin.id] });
    const closed = new Date(Date.now() - 3_600_000);
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: closed, resultsPublishedAt: closed } });
    await prisma.notification.create({ data: { recipientId: member.id, type: "season_results_published", groupId: group.id, seasonId: s.id, data: {}, dedupeKey: `season_published:${s.id}:${member.id}` } });
    await emitRecentlyPublishedSeasons();
    expect(await prisma.notification.count({ where: { recipientId: member.id } })).toBe(1);
  });

  it("antes de empezar no avisa", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const dates = { startDate: addDays(today, 5), endDate: addDays(today, 30) };
    const r = await createSeasonAction(input(group.id, gym.id, dates));
    await updateSeasonAction(r.ok ? r.data.seasonId : "", input(group.id, gym.id, { ...dates, weeklyGoal: 5 }));
    expect(await prisma.notification.count()).toBe(0);
  });

  it("adelantar el final cuenta como cerrar antes; con una fecha pasada se cierra al guardar, sin publicar", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id));
    const id = r.ok ? r.data.seasonId : "";
    await updateSeasonAction(id, input(group.id, gym.id, { endDate: addDays(today, -1) }));
    expect(await sent("season_closed_early")).toHaveLength(2);
    expect(await prisma.season.findUniqueOrThrow({ where: { id } })).toMatchObject({ finalizedAt: expect.any(Date), resultsPublishedAt: null });
  });

  it("cerrar ahora avisa una sola vez", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const r = await createSeasonAction(input(group.id, gym.id));
    const id = r.ok ? r.data.seasonId : "";
    await finalizeSeasonAction(id);
    await finalizeSeasonAction(id);
    expect(await sent("season_closed_early")).toHaveLength(2);
  });
});

describe("abrir y entregar", () => {
  beforeAll(() => {
    vi.stubEnv("JWT_SECRET", "test-secret-test-secret-test-secret");
  });

  it("abrir guarda a la primera persona y el momento; un miembro no puede", async () => {
    const { admin, second, member, gym, group } = await setup();
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -1), { resultsReveal: "manual", members: [admin.id] });
    as(member);
    expect((await openSeasonResultsAction(s.id)).ok).toBe(false);
    as(second);
    expect((await openSeasonResultsAction(s.id)).ok).toBe(true);
    as(admin);
    await openSeasonResultsAction(s.id);
    // Terminada y sin cerrar: abrir la cierra primero.
    expect(await prisma.season.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ finalizedAt: expect.any(Date), resultsOpenedById: second.id, resultsPublishedAt: null });
  });

  it("no se abre una temporada en curso", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const s = await seasonRow(group.id, gym.id, addDays(today, -5), addDays(today, 5));
    expect(await openSeasonResultsAction(s.id)).toEqual({ ok: false, error: "La temporada todavía no terminó" });
  });

  it("entregar en la app publica y dice cómo", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -1), { resultsReveal: "manual" });
    expect((await publishSeasonResultsAction(s.id, "app")).ok).toBe(true);
    expect(await prisma.season.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ resultsPublishedAt: expect.any(Date), resultsDelivery: "app" });
  });

  it("pedir el PDF la cierra si hace falta y da un link; abrirla queda para cuando se baja", async () => {
    const { admin, member, gym, group } = await setup();
    const s = await seasonRow(group.id, gym.id, addDays(today, -30), addDays(today, -1), { resultsReveal: "manual", name: "Otoño 27" });
    as(member);
    expect((await requestResultsPdfAction(s.id)).ok).toBe(false);
    as(admin);
    const r = await requestResultsPdfAction(s.id);
    expect(r).toMatchObject({ ok: true, data: { fileName: "Otoño 27.pdf", url: expect.stringMatching(new RegExp(`^/api/seasons/${s.id}/results\\.pdf\\?token=`)) } });
    expect(await prisma.season.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ finalizedAt: expect.any(Date), resultsOpenedAt: null, resultsDelivery: null, resultsPublishedAt: null, resultsPdfNonce: expect.any(String) });
  });
});

describe("el permiso y el estado se revisan de nuevo con el grupo y la temporada bloqueados", () => {
  beforeAll(() => {
    vi.stubEnv("JWT_SECRET", "test-secret-test-secret-test-secret");
  });
  const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };

  /** Corre la acción mientras otra transacción cambia algo, y la suelta recién después. */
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
  const season = (id: string) => prisma.season.findUnique({ where: { id }, include: { categories: true, awards: true } });
  const live = [addDays(today, -14), addDays(today, 14)] as const;
  const over = [addDays(today, -30), addDays(today, -1)] as const;
  const next = [addDays(today, 5), addDays(today, 20)] as const;

  it.each<[string, readonly [string, string], (id: string, i: SeasonInput) => Promise<{ ok: boolean }>, boolean?]>([
    ["editar", live, (id, i) => updateSeasonAction(id, { ...i, name: "Otra", startDate: live[0], endDate: live[1] })],
    ["borrar la próxima", next, (id) => deleteSeasonAction(id)],
    ["cerrar", live, (id) => finalizeSeasonAction(id)],
    ["abrir", over, (id) => openSeasonResultsAction(id)],
    ["publicar", over, (id) => publishSeasonResultsAction(id, "app")],
    ["pedir el PDF", over, (id) => requestResultsPdfAction(id)],
    ["abrir una cerrada", over, (id) => openSeasonResultsAction(id), true],
    ["publicar una cerrada", over, (id) => publishSeasonResultsAction(id, "app"), true],
    ["pedir el PDF de una cerrada", over, (id) => requestResultsPdfAction(id), true],
  ])("le sacan el admin en el medio: %s no se completa", async (_, [start, end], action, closed) => {
    const { second, gym, group } = await setup();
    const s = await seasonRow(group.id, gym.id, start, end, { resultsReveal: "manual", members: [second.id] });
    if (closed) await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: new Date() } });
    const before = await season(s.id);
    as(second);
    const demote = (tx: Prisma.TransactionClient) => tx.groupMember.update({ where: { groupId_userId: { groupId: group.id, userId: second.id } }, data: { role: "member" } });
    expect(await during(group.id, demote, () => action(s.id, input(group.id, gym.id)))).toEqual(DENIED);
    expect(await season(s.id)).toEqual(before);
    expect(await prisma.notification.count()).toBe(0);
  });

  it("crear tampoco", async () => {
    const { second, gym, group } = await setup();
    as(second);
    const demote = (tx: Prisma.TransactionClient) => tx.groupMember.update({ where: { groupId_userId: { groupId: group.id, userId: second.id } }, data: { role: "member" } });
    expect(await during(group.id, demote, () => createSeasonAction(input(group.id, gym.id)))).toEqual(DENIED);
    expect(await prisma.season.count()).toBe(0);
  });

  it("el grupo cambia de dueño en el medio: no reabre, no borra la empezada ni edita una terminada", async () => {
    const { admin, second, gym, group } = await setup();
    as(admin);
    const closed = await seasonRow(group.id, gym.id, addDays(today, -60), addDays(today, -40), { resultsReveal: "manual", name: "Cerrada" });
    await prisma.season.update({ where: { id: closed.id }, data: { finalizedAt: new Date() } });
    const ended = await seasonRow(group.id, gym.id, ...over, { resultsReveal: "manual", name: "Terminada" });
    for (const [id, action] of [
      [closed.id, () => reopenSeasonAction(closed.id)],
      [ended.id, () => deleteSeasonAction(ended.id)],
      [ended.id, () => updateSeasonAction(ended.id, input(group.id, gym.id, { startDate: over[0], endDate: addDays(today, 5) }))],
      [ended.id, () => updateSeasonAction(ended.id, input(group.id, gym.id, { startDate: over[0], endDate: over[1], weeklyGoal: 5 }))],
    ] as const) {
      await prisma.group.update({ where: { id: group.id }, data: { ownerId: admin.id } });
      const before = await season(id);
      const hand = (tx: Prisma.TransactionClient) => tx.group.update({ where: { id: group.id }, data: { ownerId: second.id } });
      expect(await during(group.id, hand, action)).toEqual(DENIED);
      expect(await season(id)).toEqual(before);
    }
  });

  it("empieza en el medio: ya no se cambia quién ve los puntos ni la fecha de inicio, y borrarla es del dueño", async () => {
    const { second, gym, group } = await setup();
    as(second);
    const s = await seasonRow(group.id, gym.id, ...next, { resultsReveal: "manual" });
    const start = (tx: Prisma.TransactionClient) => tx.season.update({ where: { id: s.id }, data: { startDate: localDateToDbDate(live[0]) } });
    const again = () => prisma.season.update({ where: { id: s.id }, data: { startDate: localDateToDbDate(next[0]) } });
    const edit = (o: Partial<SeasonInput>) => () => updateSeasonAction(s.id, input(group.id, gym.id, { startDate: next[0], endDate: next[1], ...o }));
    expect(await during(group.id, start, edit({ pointsVisibility: "hidden" }))).toEqual({ ok: false, error: "Ya empezó: no se puede cambiar quién ve los puntos." });
    await again();
    expect(await during(group.id, start, edit({}))).toEqual({ ok: false, error: "Ya empezó: la fecha de inicio no se puede cambiar." });
    await again();
    expect(await during(group.id, start, () => deleteSeasonAction(s.id))).toEqual(DENIED);
    expect(await season(s.id)).toMatchObject({ pointsVisibility: "all" });
  });

  it("la cierran en el medio: cerrarla otra vez no avisa de nuevo", async () => {
    const { admin, gym, group } = await setup();
    as(admin);
    const s = await seasonRow(group.id, gym.id, ...live, { resultsReveal: "manual", members: [admin.id] });
    await during(group.id, (tx) => tx.season.update({ where: { id: s.id }, data: { finalizedAt: new Date() } }), () => finalizeSeasonAction(s.id));
    expect(await prisma.notification.count({ where: { type: "season_closed_early" } })).toBe(0);
  });
});
