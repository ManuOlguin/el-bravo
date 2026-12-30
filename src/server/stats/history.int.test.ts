import { describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { getWorkoutDetail } from "@/src/features/workout/server/queries";
import { listPublicRoutines, listRoutines } from "@/src/server/routines/service";
import { getWorkoutHistory } from "./history";

describe("getWorkoutHistory", () => {
  beforeEach(resetDb);

  it("'Otra' se muestra con el nombre que se escribió", async () => {
    const u = await prisma.user.create({ data: { email: "u@u.com", passwordHash: "x" } });
    const other = await prisma.activityCategory.create({ data: { slug: "other", name: "Otra" } });
    await prisma.activity.create({
      data: { userId: u.id, activityCategoryId: other.id, customCategoryName: "Pádel", startedAt: new Date("2026-10-10T21:00:00Z"), durationMinutes: 30 },
    });
    expect((await getWorkoutHistory(u.id)).items[0].categoryName).toBe("Pádel");
  });

  it("pagina con cursor y trae series, volumen, foto y puntos por temporada", async () => {
    const u = await prisma.user.create({ data: { email: "u@u.com", passwordHash: "x" } });
    const other = await prisma.user.create({ data: { email: "o@o.com", passwordHash: "x" } });
    const cat = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza" } });
    const ex = await prisma.exercise.create({ data: { slug: "bench", name: "Banca" } });
    const group = await prisma.group.create({ data: { name: "G" } });
    const season = await prisma.season.create({
      data: { groupId: group.id, name: "Temporada Verano", startDate: new Date("2026-10-01"), endDate: new Date("2026-12-31") },
    });

    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const a = await prisma.activity.create({
        data: { userId: u.id, activityCategoryId: cat.id, startedAt: new Date(Date.UTC(2026, 9, 10 + i, 21)), durationMinutes: 30 + i },
      });
      ids.push(a.id);
    }
    await prisma.activity.create({ data: { userId: other.id, activityCategoryId: cat.id, startedAt: new Date(), durationMinutes: 10 } });
    const newest = ids[4];
    const chest = await prisma.muscle.create({ data: { slug: "pectoral", name: "Pectoral", groupKey: "chest" } });
    await prisma.exerciseMuscle.create({ data: { exerciseId: ex.id, muscleId: chest.id, percentage: 100 } });
    const routine = await prisma.routine.create({ data: { userId: u.id, name: "Empuje", exercises: { create: [{ exerciseId: ex.id, position: 0 }] } } });
    await prisma.activity.update({ where: { id: newest }, data: { routineId: routine.id } });
    await prisma.activityExercise.create({
      data: {
        activityId: newest,
        exerciseId: ex.id,
        position: 0,
        sets: { create: [{ position: 0, reps: 10, weightKg: 50 }, { position: 1, reps: 8, weightKg: 60 }, { position: 2, reps: 8, weightKg: 60, completed: false }] },
      },
    });
    await prisma.activityMedia.create({ data: { activityId: newest, url: "https://img/full.webp", thumbUrl: "https://img/t.webp" } });
    await prisma.scoreEntry.create({ data: { seasonId: season.id, userId: u.id, activityId: newest, kind: "workout", points: 26 } });

    const p1 = await getWorkoutHistory(u.id, { limit: 2 });
    expect(p1.items.map((i) => i.id)).toEqual([ids[4], ids[3]]);
    expect(p1.items[0]).toMatchObject({
      categoryName: "Fuerza",
      categorySlug: "strength",
      routine: { id: routine.id, name: "Empuje" },
      durationMinutes: 34,
      sets: 2,
      volumeKg: 980,
      thumbUrl: "https://img/t.webp",
      points: [{ seasonId: season.id, seasonName: "Temporada Verano", points: 26 }],
    });
    expect(p1.items[1].points).toEqual([]);
    expect(p1.items[1].routine).toBeNull();

    const p2 = await getWorkoutHistory(u.id, { limit: 2, cursor: p1.nextCursor });
    const p3 = await getWorkoutHistory(u.id, { limit: 2, cursor: p2.nextCursor });
    expect([...p2.items, ...p3.items].map((i) => i.id)).toEqual([ids[2], ids[1], ids[0]]);
    expect(p3.nextCursor).toBeNull();
  });

  it("la rutina trae los mismos músculos en Rutinas, el perfil, el historial y el detalle", async () => {
    const u = await prisma.user.create({ data: { email: "u@u.com", passwordHash: "x" } });
    const cat = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza" } });
    const exercise = async (slug: string, groupKey: string) => {
      const muscle = await prisma.muscle.create({ data: { slug, name: slug, groupKey } });
      return prisma.exercise.create({ data: { slug: `e-${slug}`, name: slug, muscles: { create: [{ muscleId: muscle.id, percentage: 100 }] } } });
    };
    const [squat, bench] = [await exercise("cuadriceps", "legs"), await exercise("pectoral", "chest")];
    const sets = (n: number) => ({ create: Array.from({ length: n }, (_, position) => ({ position, targetReps: 8 })) });
    const routine = await prisma.routine.create({
      data: {
        userId: u.id, name: "Lunes", visibility: "public",
        exercises: { create: [{ exerciseId: bench.id, position: 0, sets: sets(1) }, { exerciseId: squat.id, position: 1, sets: sets(5) }] },
      },
    });
    const activity = await prisma.activity.create({ data: { userId: u.id, activityCategoryId: cat.id, startedAt: new Date(), durationMinutes: 30, routineId: routine.id } });

    const [listed] = await listRoutines(u.id);
    expect(listed.muscles).toEqual([{ groupKey: "legs", weight: 500 }, { groupKey: "chest", weight: 100 }]);
    expect((await listPublicRoutines(u.id))[0].muscles).toEqual(listed.muscles);
    expect((await getWorkoutHistory(u.id)).items[0].routine).toEqual({ id: routine.id, name: "Lunes", muscles: listed.muscles });
    expect((await getWorkoutDetail(activity.id))?.routine).toEqual({ id: routine.id, name: "Lunes", muscles: listed.muscles });

    await prisma.routine.delete({ where: { id: routine.id } });
    expect((await getWorkoutHistory(u.id)).items[0].routine).toBeNull();
    expect((await getWorkoutDetail(activity.id))?.routine).toBeNull();
  });
});
