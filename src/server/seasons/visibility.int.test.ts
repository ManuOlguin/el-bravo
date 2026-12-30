import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { getSeasonStandings } from "@/src/server/scoring/queries";
import { recomputeSeason } from "@/src/server/scoring/recompute";
import { standingsView } from "./visibility";

const TZ = "America/Argentina/Buenos_Aires";
const at = (date: string, time = "18:00") => zonedToUtc(date, time, TZ);
const NOW = at("2026-12-16", "22:00"); // miércoles de la segunda semana

let ana: string, beto: string, groupId: string, seasonId: string, catId: string;
const train = (userId: string, date: string, minutes = 45, time = "18:00") =>
  prisma.activity.create({ data: { userId, activityCategoryId: catId, startedAt: at(date, time), durationMinutes: minutes } });

beforeEach(async () => {
  await resetDb();
  ana = (await prisma.user.create({ data: { email: "a@x.com", passwordHash: "x", name: "Ana" } })).id;
  beto = (await prisma.user.create({ data: { email: "b@x.com", passwordHash: "x", name: "Beto" } })).id;
  catId = (await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } })).id;
  groupId = (
    await prisma.group.create({
      data: { name: "G", timezone: TZ, members: { create: [{ userId: ana, role: "admin" }, { userId: beto, role: "member" }] } },
    })
  ).id;
  seasonId = (
    await prisma.season.create({
      data: {
        groupId, name: "Verano", startDate: localDateToDbDate("2026-12-07"), endDate: localDateToDbDate("2026-12-27"), weeklyGoal: 3,
        members: { create: [{ userId: ana }, { userId: beto }] },
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    })
  ).id;
  for (const d of ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-14", "2026-12-15"]) await train(ana, d);
  await train(ana, "2026-12-15", 30, "08:00"); // mismo día: no suma otro
  await train(beto, "2026-12-08");
  await train(beto, "2026-12-16", 10); // no llega al mínimo del día
  await recomputeSeason(seasonId, { now: NOW });
});

describe("standingsView", () => {
  it("la tabla de hoy, con la persona, los días de esta semana y las semanas cumplidas", async () => {
    const standings = await getSeasonStandings(seasonId);
    const v = await standingsView({ seasonId, viewerId: beto, now: NOW });
    expect(v).toMatchObject({ mode: "all", revealed: false, sealed: false, totalWeeks: 3, above: null, inactive: [] });
    expect(v.rows).toEqual([
      {
        userId: ana,
        who: { id: ana, name: "Ana", initials: "A", photoUrl: null },
        hasProfile: true,
        state: "active",
        rank: 1,
        points: standings[0].points,
        weekDays: 2,
        weeksMet: [true, false],
        totalDays: 5,
        stats: { weeksGoalMet: 1, bestStreak: standings[0].bestStreak, currentStreak: standings[0].currentStreak, minutes: standings[0].minutes, activities: 6 },
      },
      expect.objectContaining({ userId: beto, rank: 2, points: standings[1].points, weekDays: 0, weeksMet: [false, false], totalDays: 1 }),
    ]);
    expect(v.me).toEqual(v.rows[1]);
    expect(v.me?.who).toEqual({ id: beto, name: "Beto", initials: "B", photoUrl: null, you: true });
  });

  it("quien se fue va aparte, sin puesto y con su nombre aunque ya no esté en el grupo", async () => {
    await prisma.groupMember.delete({ where: { groupId_userId: { groupId, userId: beto } } });
    await prisma.seasonStanding.update({ where: { seasonId_userId: { seasonId, userId: beto } }, data: { state: "left", rank: 3 } });
    const v = await standingsView({ seasonId, viewerId: ana, now: NOW });
    expect(v.rows.map((r) => r.userId)).toEqual([ana]);
    expect(v.inactive).toMatchObject([{ userId: beto, who: { name: "Beto" }, state: "left", rank: null, points: expect.any(Number) }]);
    // Ya no es del grupo: no recibe nada.
    expect(await standingsView({ seasonId, viewerId: beto, now: NOW })).toMatchObject({ sealed: true, me: null, rows: [], inactive: [] });
  });

  it("un descalificado no tiene puntos; una cuenta eliminada no tiene nombre ni link", async () => {
    await prisma.seasonStanding.update({ where: { seasonId_userId: { seasonId, userId: beto } }, data: { state: "disqualified", rank: 3 } });
    await prisma.user.update({ where: { id: beto }, data: { deletedAt: NOW } });
    const v = await standingsView({ seasonId, viewerId: ana, now: NOW });
    expect(v.inactive).toMatchObject([{ who: { name: "Cuenta eliminada" }, hasProfile: false, state: "disqualified", rank: null, points: null }]);
  });

  it("aplica el modo guardado", async () => {
    await prisma.season.update({ where: { id: seasonId }, data: { pointsVisibility: "hidden" } });
    const v = await standingsView({ seasonId, viewerId: beto, now: NOW });
    expect(v.mode).toBe("hidden");
    expect(v.rows.map((r) => [r.userId, r.points === null, r.rank])).toEqual([[ana, true, null], [beto, false, null]]);
  });

  it("antes de empezar no hay semanas empezadas", async () => {
    const v = await standingsView({ seasonId, viewerId: ana, now: at("2026-12-01") });
    expect(v).toMatchObject({ sealed: false, totalWeeks: 3 });
    expect(v.rows[0].weeksMet).toEqual([]);
  });

  it("terminada: sellada para todos hasta que un admin la abre; publicada, la ven todos", async () => {
    const now = at("2027-02-01");
    const see = (viewerId: string) => standingsView({ seasonId, viewerId, now });
    const sealed = { mode: "all", revealed: false, sealed: true, totalWeeks: 3, me: null, above: null, rows: [], inactive: [] };
    expect(await see(beto)).toEqual(sealed);
    expect(await see(ana)).toEqual(sealed);
    await prisma.season.update({ where: { id: seasonId }, data: { finalizedAt: now } });
    expect(await see(ana)).toEqual(sealed);
    await prisma.season.update({ where: { id: seasonId }, data: { resultsOpenedAt: now, resultsOpenedById: ana } });
    expect(await see(ana)).toMatchObject({ revealed: true, sealed: false });
    expect(await see(beto)).toEqual(sealed);
    await prisma.season.update({ where: { id: seasonId }, data: { resultsPublishedAt: now } });
    const v = await see(beto);
    expect(v).toMatchObject({ revealed: true, sealed: false });
    expect(v.rows[0]).toMatchObject({ weekDays: 0, weeksMet: [true, false, false] });
  });
});
