import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { workoutFixtures } from "@/tests/setup/workouts";
import { DEFAULT_TZ, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { getWorkoutCelebration } from "@/src/features/workout/server/celebration";
import { getUserStats } from "@/src/server/stats";
import { getStatsExtras } from "./data";

const lift = (userId: string, activityCategoryId: string, exerciseId: string, date: string, weightKg: number | null, completed = true, reps = 10) =>
  prisma.activity.create({
    data: {
      userId,
      activityCategoryId,
      startedAt: zonedToUtc(date, "18:00", DEFAULT_TZ),
      durationMinutes: 60,
      exercises: { create: [{ exerciseId, position: 0, sets: { create: [{ position: 0, reps, weightKg, completed }] } }] },
    },
  });

describe("getStatsExtras", () => {
  beforeEach(resetDb);

  it("recorta kilos y series al período, y calcula las marcas con todo", async () => {
    const { user, other, cat, bench } = await workoutFixtures();
    await lift(user.id, cat.id, bench.id, "2026-09-07", 40);
    await lift(user.id, cat.id, bench.id, "2026-12-22", 50);
    await lift(user.id, cat.id, bench.id, "2026-12-23", 90, false);
    await lift(other.id, cat.id, bench.id, "2026-12-22", 200);

    const extras = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" });
    expect(extras).toMatchObject({ volumeKg: 500, sets: 1, minutes: 120 });
    expect(extras.marks).toHaveLength(1);
    expect(extras.marks[0]).toMatchObject({ name: "Press banca", unit: "kg", from: 40, to: 50 });
  });

  it("entre dos fechas: las dos entran, lo de afuera no, y sus marcas salen solo de esos días", async () => {
    const { user, cat, bench } = await workoutFixtures();
    await lift(user.id, cat.id, bench.id, "2026-10-06", 40);
    await lift(user.id, cat.id, bench.id, "2026-10-07", 50);
    await lift(user.id, cat.id, bench.id, "2026-10-14", 60);
    await lift(user.id, cat.id, bench.id, "2026-10-15", 80);
    const extras = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-10-07", end: "2026-10-14" });
    expect(extras).toMatchObject({ volumeKg: 1100, sets: 2, minutes: 120, longest: { date: "2026-10-14" } });
    expect(extras.activities[cat.id].recent.map((r) => r.date)).toEqual(["2026-10-14", "2026-10-07"]);
    expect(extras.periodMarks).toMatchObject([{ from: 50, to: 60, since: "2026-10-07" }]);
    expect(extras.marks).toMatchObject([{ from: 40, to: 80 }]);
  });

  it("la marca es lo mejor del ejercicio, también si fue en el calentamiento", async () => {
    const { user, cat, bench, row } = await workoutFixtures();
    const day = (date: string, exerciseId: string, sets: { kind: "warmup" | "normal" | "approach" | "drop" | "failure"; reps: number; weightKg: number | null }[]) =>
      prisma.activity.create({
        data: {
          userId: user.id,
          activityCategoryId: cat.id,
          startedAt: zonedToUtc(date, "18:00", DEFAULT_TZ),
          durationMinutes: 60,
          exercises: { create: [{ exerciseId, position: 0, sets: { create: sets.map((x, position) => ({ ...x, position, completed: true })) } }] },
        },
      });
    await day("2026-12-08", bench.id, [{ kind: "warmup", reps: 10, weightKg: 90 }, { kind: "normal", reps: 10, weightKg: 60 }]);
    await day("2026-12-22", bench.id, [{ kind: "warmup", reps: 10, weightKg: 100 }, { kind: "failure", reps: 10, weightKg: 70 }]);
    await day("2026-12-09", row.id, [{ kind: "warmup", reps: 30, weightKg: null }, { kind: "normal", reps: 8, weightKg: null }]);
    const { marks, sets } = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" });
    expect(marks).toMatchObject([{ name: "Press banca", from: 90, to: 100 }, { name: "Remo", unit: "reps", to: 30 }]);
    expect(sets).toBe(6);
  });

  it("un récord hecho en el calentamiento se festeja y es la marca de Stats", async () => {
    const { user, cat, bench } = await workoutFixtures();
    await lift(user.id, cat.id, bench.id, "2026-12-08", 50);
    const heavy = await lift(user.id, cat.id, bench.id, "2026-12-22", 90);
    await prisma.activitySet.updateMany({ where: { activityExercise: { activityId: heavy.id } }, data: { kind: "warmup" } });
    expect((await getWorkoutCelebration(user.id, heavy.id, [])).records).toMatchObject([{ exerciseId: bench.id, weightKg: 90, previousKg: 50 }]);
    expect((await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" })).marks).toMatchObject([{ from: 50, to: 90 }]);
    expect((await getUserStats(user.id)).personalRecords).toMatchObject([{ exerciseId: bench.id, bestWeightKg: 90 }]);
  });

  it("sin peso, la marca va en repeticiones", async () => {
    const { user, cat, row } = await workoutFixtures();
    await lift(user.id, cat.id, row.id, "2026-09-07", null, true, 6);
    await lift(user.id, cat.id, row.id, "2026-12-22", null, true, 9);
    await lift(user.id, cat.id, row.id, "2026-12-23", null, false, 30);
    const { marks } = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" });
    expect(marks).toMatchObject([{ name: "Remo", unit: "reps", from: 6, to: 9 }]);
  });

  it("una actividad \"Otra\" se llama como la escribiste", async () => {
    const { user } = await workoutFixtures();
    const other = await prisma.activityCategory.create({ data: { slug: "other", name: "Otra" } });
    await prisma.activity.create({
      data: { userId: user.id, activityCategoryId: other.id, customCategoryName: "Pádel", startedAt: zonedToUtc("2026-12-22", "18:00", DEFAULT_TZ), durationMinutes: 60 },
    });
    const { activities } = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" });
    expect(activities[other.id].recent[0].title).toBe("Pádel");
  });

  it("encuentra los días dobles y la sesión más larga del período", async () => {
    const { user } = await workoutFixtures();
    const run = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
    for (const [time, minutes] of [["08:00", 30], ["19:00", 45]] as const)
      await prisma.activity.create({
        data: { userId: user.id, activityCategoryId: run.id, startedAt: zonedToUtc("2026-12-22", time, DEFAULT_TZ), durationMinutes: minutes },
      });
    const extras = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-21" });
    expect(extras.doubleDays).toEqual(["2026-12-22"]);
    expect(extras.longest).toMatchObject({ minutes: 45, date: "2026-12-22" });
    // Dos veces el mismo día no alcanza para comparar: queda como marca de un solo día.
    expect(extras.marks).toMatchObject([{ name: "Running", unit: "min", from: 45, to: 45, steps: [{ date: "2026-12-22", value: 45 }] }]);
  });

  it("trae las últimas veces de cada actividad del período, con el nombre de la rutina", async () => {
    const { user, cat, bench } = await workoutFixtures();
    await lift(user.id, cat.id, bench.id, "2026-09-07", 40);
    const last = await lift(user.id, cat.id, bench.id, "2026-12-22", 50);
    const routine = await prisma.routine.create({ data: { userId: user.id, name: "Empuje" } });
    await prisma.activity.update({ where: { id: last.id }, data: { routineId: routine.id } });

    const { activities } = await getStatsExtras(user.id, { tz: DEFAULT_TZ, start: "2026-12-07" });
    expect(activities).toEqual({
      [cat.id]: { slug: cat.slug, recent: [expect.objectContaining({ id: last.id, title: "Empuje", date: "2026-12-22", minutes: 60 })] },
    });
  });
});
