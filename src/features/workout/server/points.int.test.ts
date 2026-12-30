import { beforeEach, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { recomputeSeason } from "@/src/server/scoring/recompute";
import { getPointsGained, getWeekRewards, getWorkoutPoints, getWorkoutTotals } from "./points";
import { currentScoringEffects } from "./queries";

beforeEach(resetDb);

it("la suma de los entrenamientos da el total de la temporada, con la semana aparte", async () => {
  const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });
  const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const group = await prisma.group.create({ data: { name: "G", members: { create: { userId: user.id, role: "admin" } } } });
  const season = await prisma.season.create({
    data: {
      groupId: group.id, name: "T", startDate: new Date("2026-12-21"), endDate: new Date("2027-01-31"),
      members: { create: { userId: user.id } }, categories: { create: { activityCategoryId: cat.id, weight: 1 } },
    },
  });
  const ids: string[] = [];
  for (const day of ["21", "23", "26"]) {
    const a = await prisma.activity.create({
      data: { userId: user.id, activityCategoryId: cat.id, clientRequestId: day, startedAt: new Date(`2026-12-${day}T15:00:00Z`), durationMinutes: 30 },
    });
    ids.push(a.id);
  }
  await recomputeSeason(season.id, { now: new Date("2026-12-27T15:00:00Z") });

  const totals = await Promise.all(ids.map(async (id) => (await getWorkoutPoints(id, user.id))[0]));
  const standing = await prisma.seasonStanding.findFirstOrThrow({ where: { seasonId: season.id, userId: user.id } });
  expect(totals.map((p) => p.total)).toEqual([20, 20, 20]);
  expect(totals.map((p) => p.week)).toEqual([null, null, { met: true, points: 20, bonus: 0 }]);
  const rewards = await getWeekRewards(user.id, ids, [season.id]);
  expect([...rewards]).toEqual([[ids[2], { seasonId: season.id, met: true, points: 20, bonus: 0 }]]);
  const apart = [...rewards.values()].reduce((n, r) => n + (r.points ?? 0) + (r.bonus ?? 0), 0);
  expect(totals.reduce((n, p) => n + p.total, 0) + apart).toBe(standing.points);
  expect(totals[2]).toMatchObject({ groupName: "G", dayMinutes: 30, minDailyMinutes: 20, sharedDay: false });
  expect(totals[2].rows.map((r) => r.label)).toEqual(["El día", "30 min"]);

  // Inicio dice lo que subió tu total hoy: con la semana que cumplió, no solo lo del entrenamiento.
  expect(await getPointsGained([ids[2]], user.id, season.id)).toBe(40);
  expect(await getPointsGained(ids, user.id, season.id)).toBe(standing.points);
  expect(await getPointsGained([ids[2]], user.id, undefined)).toBe(0);

  // Para quien mira uno ajeno: lo que sumó ese entrenamiento, sin la semana cumplida ni de dónde salió.
  expect(await getWorkoutTotals(ids[2], user.id, new Date("2026-12-27T15:00:00Z"))).toEqual([{ seasonId: season.id, seasonName: "T", groupId: group.id, groupName: "G", total: 20 }]);
});

it("a un descalificado no le muestra puntos de esa temporada", async () => {
  const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });
  const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const group = await prisma.group.create({ data: { name: "G", members: { create: { userId: user.id, role: "admin" } } } });
  const season = await prisma.season.create({
    data: { groupId: group.id, name: "T", startDate: new Date("2026-12-21"), endDate: new Date("2027-01-31"), categories: { create: { activityCategoryId: cat.id, weight: 1 } } },
  });
  const a = await prisma.activity.create({ data: { userId: user.id, activityCategoryId: cat.id, startedAt: new Date("2026-12-21T15:00:00Z"), durationMinutes: 45 } });
  const now = new Date("2026-12-22T15:00:00Z");
  await recomputeSeason(season.id, { now });
  expect((await getWorkoutPoints(a.id, user.id)).map((p) => p.total)).toEqual([23]);
  expect((await currentScoringEffects(user.id, a.id)).map((e) => e.activityPoints)).toEqual([23]);

  await prisma.seasonMember.updateMany({ where: { seasonId: season.id }, data: { disqualifiedAt: now } });
  await recomputeSeason(season.id, { now });
  expect(await getWorkoutPoints(a.id, user.id)).toEqual([]);
  expect(await getWorkoutTotals(a.id, user.id, now)).toEqual([]);
  expect(await currentScoringEffects(user.id, a.id)).toEqual([]);
});

it("a quien se fue de la temporada, reintentar un guardado no le devuelve un puesto", async () => {
  const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });
  const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const group = await prisma.group.create({ data: { name: "G", members: { create: { userId: user.id, role: "admin" } } } });
  const season = await prisma.season.create({
    data: { groupId: group.id, name: "T", startDate: new Date("2026-12-21"), endDate: new Date("2027-01-31"), categories: { create: { activityCategoryId: cat.id, weight: 1 } } },
  });
  const a = await prisma.activity.create({ data: { userId: user.id, activityCategoryId: cat.id, startedAt: new Date("2026-12-21T15:00:00Z"), durationMinutes: 45 } });
  const now = new Date("2026-12-22T15:00:00Z");
  await recomputeSeason(season.id, { now });
  await prisma.groupMember.updateMany({ where: { userId: user.id }, data: { leftAt: now } });
  await recomputeSeason(season.id, { now });
  expect(await prisma.seasonStanding.findFirst({ where: { userId: user.id } })).toMatchObject({ state: "left", points: 23 });
  expect(await currentScoringEffects(user.id, a.id)).toEqual([]);
});
