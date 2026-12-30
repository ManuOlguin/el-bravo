import { describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { DEFAULT_TZ, addDays, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { getProfileStats, getUserStats } from "./getUserStats";

const NOW = zonedToUtc("2026-11-04", "12:00", DEFAULT_TZ);

async function setup() {
  const user = await prisma.user.create({ data: { email: "u@u.com", passwordHash: "x", name: "U", weeklyGoal: 2 } });
  const gym = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza" } });
  const run = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const chest = await prisma.muscle.create({ data: { name: "Pecho", slug: "pecho", groupKey: "chest" } });
  const triceps = await prisma.muscle.create({ data: { name: "Tríceps", slug: "triceps", groupKey: "arms" } });
  const bench = await prisma.exercise.create({
    data: {
      slug: "bench",
      name: "Press de banca",
      muscles: { create: [{ muscleId: chest.id, percentage: 70 }, { muscleId: triceps.id, percentage: 30 }] },
    },
  });
  return { user, gym, run, bench };
}

describe("getUserStats", () => {
  beforeEach(resetDb);

  it("agrega volumen, series, récords y músculos desde la DB, en la zona del usuario", async () => {
    const { user, gym, run, bench } = await setup();
    const a1 = await prisma.activity.create({
      data: { userId: user.id, activityCategoryId: gym.id, startedAt: zonedToUtc("2026-11-02", "18:00", DEFAULT_TZ), durationMinutes: 60 },
    });
    await prisma.activityExercise.create({
      data: {
        activityId: a1.id,
        exerciseId: bench.id,
        position: 0,
        sets: {
          create: [
            { position: 0, reps: 10, weightKg: 60 },
            { position: 1, reps: 5, weightKg: 80 },
            { position: 2, reps: 20, weightKg: 100, completed: false }, // no cuenta
            { position: 3, kind: "warmup", reps: 1, weightKg: 90 }, // el tipo de serie no importa: es el récord
          ],
        },
      },
    });
    // Domingo 23:30 AR: semana anterior.
    await prisma.activity.create({
      data: { userId: user.id, activityCategoryId: run.id, startedAt: zonedToUtc("2026-11-01", "23:30", DEFAULT_TZ), durationMinutes: 30 },
    });

    const s = await getUserStats(user.id, { now: NOW });
    expect(s.totals).toEqual({ workouts: 2, minutes: 90, volumeKg: 1090, sets: 3 });
    expect(s.thisWeek).toMatchObject({ weekKey: "2026-11-02", workouts: 1, done: 1, goal: 2 });
    expect(s.activeWeeksStreak).toBe(2);
    expect(s.personalRecords).toEqual([
      { exerciseId: bench.id, exerciseName: "Press de banca", bestWeightKg: 90, bestReps: 1, date: "2026-11-02" },
    ]);
    // 60 min de banca (las 3 series completadas) → 70 % pecho, 30 % tríceps. Correr no suma músculos.
    expect(s.muscleMinutes.groups).toEqual([
      { groupKey: "chest", minutes: 42 },
      { groupKey: "arms", minutes: 18 },
    ]);
    expect(s.muscleMinutes.muscles.map((m) => [m.name, m.minutes, m.workouts])).toEqual([
      ["Pecho", 42, 1],
      ["Tríceps", 18, 1],
    ]);
    expect(s.byCategory.map((c) => c.name)).toEqual(["Fuerza", "Running"]);
  });

  it("minutos por músculo respetan el rango elegido", async () => {
    const { user, gym, bench } = await setup();
    const old = await prisma.activity.create({
      data: { userId: user.id, activityCategoryId: gym.id, startedAt: zonedToUtc("2026-08-03", "18:00", DEFAULT_TZ), durationMinutes: 50 },
    });
    await prisma.activityExercise.create({
      data: { activityId: old.id, exerciseId: bench.id, position: 0, sets: { create: [{ position: 0, reps: 10, weightKg: 60 }] } },
    });
    const last4 = await getUserStats(user.id, { now: NOW, range: "4w" });
    expect(last4.muscleMinutes.groups).toEqual([]);
    const all = await getUserStats(user.id, { now: NOW, range: "all" });
    expect(all.muscleMinutes.groups).toEqual([
      { groupKey: "chest", minutes: 35 },
      { groupKey: "arms", minutes: 15 },
    ]);
  });

  it("entre dos fechas: los músculos son solo de esos días, con los dos adentro", async () => {
    const { user, gym, bench } = await setup();
    for (const date of ["2026-10-06", "2026-10-07", "2026-10-09", "2026-10-10"])
      await prisma.activity.create({
        data: {
          userId: user.id,
          activityCategoryId: gym.id,
          startedAt: zonedToUtc(date, "23:30", DEFAULT_TZ),
          durationMinutes: 50,
          exercises: { create: [{ exerciseId: bench.id, position: 0, sets: { create: [{ position: 0, reps: 10, weightKg: 60 }] } }] },
        },
      });
    const s = await getUserStats(user.id, { now: NOW, range: { from: "2026-10-07", to: "2026-10-09" } });
    expect(s.muscleMinutes.groups).toEqual([{ groupKey: "chest", minutes: 70 }, { groupKey: "arms", minutes: 30 }]);
    expect(s.weekly).toEqual([{ weekKey: "2026-10-05", workouts: 2, minutes: 100 }]);
    expect(s.goalProgress).toMatchObject([{ weekKey: "2026-10-05", done: 2, extra: 2 }]);
  });

  it("no trunca: 200 actividades con series, en menos de 500 ms", async () => {
    const { user, gym, bench } = await setup();
    const start = "2026-11-04";
    await prisma.activity.createMany({
      data: Array.from({ length: 200 }, (_, i) => ({
        id: `act${String(i).padStart(4, "0")}`,
        userId: user.id,
        activityCategoryId: gym.id,
        startedAt: zonedToUtc(addDays(start, -i), "18:00", DEFAULT_TZ),
        durationMinutes: 45,
      })),
    });
    await prisma.activityExercise.createMany({
      data: Array.from({ length: 200 }, (_, i) => ({ id: `ae${i}`, activityId: `act${String(i).padStart(4, "0")}`, exerciseId: bench.id, position: 0 })),
    });
    await prisma.activitySet.createMany({
      data: Array.from({ length: 200 }, (_, i) => [0, 1, 2, 3, 4].map((p) => ({ activityExerciseId: `ae${i}`, position: p, reps: 10, weightKg: 50 }))).flat(),
    });

    const t0 = performance.now();
    const s = await getUserStats(user.id, { now: NOW });
    const elapsed = performance.now() - t0;

    expect(s.totals.workouts).toBe(200);
    expect(s.totals.sets).toBe(1000);
    expect(s.activeWeeksStreak).toBe(30); // 200 días seguidos hasta el miércoles: 3 + 28×7 + 1 → 30 semanas
    expect(elapsed).toBeLessThan(500);
  });

  it("lee el historial del objetivo y suma juntas todas las 'Otra'", async () => {
    const { user } = await setup();
    const other = await prisma.activityCategory.create({ data: { slug: "other", name: "Otra" } });
    await prisma.userWeeklyGoal.createMany({
      data: [{ userId: user.id, effectiveFrom: "1970-01-05", goal: 1 }, { userId: user.id, effectiveFrom: "2026-11-02", goal: 4 }],
    });
    for (const [date, customCategoryName] of [["2026-10-28", "Pádel"], ["2026-11-03", "Bochas"]] as const) {
      await prisma.activity.create({
        data: { userId: user.id, activityCategoryId: other.id, customCategoryName, startedAt: zonedToUtc(date, "18:00", DEFAULT_TZ), durationMinutes: 30 },
      });
    }
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    const s = await getUserStats(user.id, { now: NOW });
    vi.unstubAllEnvs();
    expect(s.thisWeek).toMatchObject({ goal: 4, countsDays: true });
    expect(s.currentStreakWeeks).toBe(1);
    expect(s.byCategory).toEqual([{ categoryId: other.id, name: "Otra", workouts: 2, minutes: 60 }]);
  });

  it("la semana del registro sale de la cuenta, en la zona de la persona", async () => {
    const { user, gym } = await setup();
    // Domingo 1/11 a las 22:00 en Buenos Aires: ya es lunes 2 en UTC, pero la semana es la del 26/10.
    await prisma.user.update({ where: { id: user.id }, data: { createdAt: zonedToUtc("2026-11-01", "22:00", DEFAULT_TZ) } });
    for (const date of ["2026-11-01", "2026-11-03"]) {
      await prisma.activity.create({ data: { userId: user.id, activityCategoryId: gym.id, startedAt: zonedToUtc(date, "22:30", DEFAULT_TZ), durationMinutes: 40 } });
    }
    for (const s of [await getUserStats(user.id, { now: NOW }), await getProfileStats(user.id, { now: NOW })]) {
      expect(s.goalProgress.map((w) => [w.weekKey, w.skipped])).toEqual([["2026-10-26", true], ["2026-11-02", undefined]]);
      expect(s.totals.workouts).toBe(2);
    }
  });

  it("usuario sin actividades", async () => {
    const { user } = await setup();
    const s = await getUserStats(user.id, { now: NOW });
    expect(s.totals.workouts).toBe(0);
    expect(s.personalRecords).toEqual([]);
    expect(s.muscleMinutes).toEqual({ groups: [], muscles: [] });
    expect(s.goalProgress).toEqual([]);
    expect(s.weekly).toHaveLength(12);
  });

  it("los números del perfil, sin leer las series: los mismos que con todo", async () => {
    const { user, gym, run, bench } = await setup();
    await prisma.userWeeklyGoal.createMany({
      data: [{ userId: user.id, effectiveFrom: "1970-01-05", goal: 1 }, { userId: user.id, effectiveFrom: "2026-10-26", goal: 2 }],
    });
    // Una semana sin entrenar en el medio, un día doble y más de 12 semanas: ni la racha ni las semanas son un número redondo.
    for (const [date, time] of [["2026-06-02", "10:00"], ["2026-10-13", "18:00"], ["2026-10-27", "08:00"], ["2026-10-27", "20:00"], ["2026-10-29", "18:00"], ["2026-11-01", "23:30"], ["2026-11-02", "18:00"], ["2026-11-03", "18:00"]] as const) {
      const a = await prisma.activity.create({
        data: { userId: user.id, activityCategoryId: date < "2026-11" ? gym.id : run.id, startedAt: zonedToUtc(date, time, DEFAULT_TZ), durationMinutes: 47 },
      });
      await prisma.activityExercise.create({ data: { activityId: a.id, exerciseId: bench.id, position: 0, sets: { create: [{ position: 0, reps: 10, weightKg: 60 }] } } });
    }
    for (const now of [NOW, zonedToUtc("2026-11-20", "12:00", DEFAULT_TZ)]) {
      const all = await getUserStats(user.id, { now, range: "all" });
      const light = await getProfileStats(user.id, { now });
      expect(all.totals).toMatchObject({ workouts: 8, minutes: 8 * 47, sets: 8 });
      expect(light).toEqual({
        thisWeek: all.thisWeek,
        currentStreakWeeks: all.currentStreakWeeks,
        perfectWeeks: all.perfectWeeks,
        goalProgress: all.goalProgress,
        totals: { workouts: all.totals.workouts, minutes: all.totals.minutes },
      });
    }

    const sets = vi.spyOn((globalThis as unknown as { prisma: typeof prisma }).prisma.activitySet, "findMany");
    await getProfileStats(user.id, { now: NOW });
    expect(sets).not.toHaveBeenCalled();
    await getUserStats(user.id, { now: NOW });
    expect(sets).toHaveBeenCalledTimes(1);
    sets.mockRestore();
  });
});
