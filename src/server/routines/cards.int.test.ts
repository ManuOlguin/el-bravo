import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { target, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));

import { createRoutine, getPublicRoutine, getRoutineForEditor, getRoutineLastUse, listRoutineCards, setRoutineVisibility } from "./service";

const setup = async () => {
  const f = await workoutFixtures();
  const { routineId } = await createRoutine(f.user.id, { name: "A", exercises: [{ exerciseId: f.bench.id, restSeconds: null, notes: null, sets: [target] }] });
  const train = (day: number, durationMinutes: number, userId = f.user.id) =>
    prisma.activity.create({ data: { userId, activityCategoryId: f.cat.id, routineId, startedAt: new Date(Date.UTC(2026, 11, day, 21)), durationMinutes } });
  return { ...f, routineId, train };
};

describe("lista de rutinas", () => {
  beforeEach(resetDb);

  it("duración habitual: la mediana de las últimas cinco; sin entrenamientos, null", async () => {
    const { user, routineId, train } = await setup();
    expect(await listRoutineCards(user.id)).toMatchObject([{ id: routineId, usualMinutes: null, lastUsedAt: null, uses: 0, muscles: [] }]);
    for (const [day, min] of [[1, 10], [2, 60], [3, 58], [4, 240], [5, 62], [6, 65]]) await train(day, min);
    expect((await listRoutineCards(user.id))[0]).toMatchObject({ usualMinutes: 62, uses: 6 });
  });

  it("los músculos salen iguales en la lista y en el detalle", async () => {
    const { user } = await setup();
    const chest = await prisma.muscle.create({ data: { slug: "pectoral", name: "Pectoral", groupKey: "chest" } });
    const press = await prisma.exercise.create({ data: { slug: "press", name: "Press", muscles: { create: [{ muscleId: chest.id, percentage: 70 }] } } });
    const { routineId } = await createRoutine(user.id, { name: "B", exercises: [{ exerciseId: press.id, restSeconds: null, notes: null, sets: [target, target] }] });
    const muscles = [{ groupKey: "chest", weight: 140 }];
    expect((await listRoutineCards(user.id)).find((r) => r.id === routineId)?.muscles).toEqual(muscles);
    expect((await getPublicRoutine(user.id, routineId)).muscles).toEqual(muscles);
  });

  it("última vez: la propia, no la de otra persona", async () => {
    const { user, other, routineId, train } = await setup();
    expect(await getRoutineLastUse(user.id, routineId)).toBeNull();
    await train(3, 50);
    await train(9, 50, other.id);
    expect((await getRoutineLastUse(user.id, routineId))?.toISOString()).toBe("2026-12-03T21:00:00.000Z");
  });

  it("cambiar la visibilidad no toca ejercicios ni ids, y solo la cambia su autor", async () => {
    const { user, other, routineId } = await setup();
    const before = await getRoutineForEditor(user.id, routineId);
    await setRoutineVisibility(user.id, routineId, "public");
    expect(await getRoutineForEditor(user.id, routineId)).toEqual({ ...before, visibility: "public" });
    await expect(setRoutineVisibility(other.id, routineId, "private")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
