import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/activities/effects", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/effects")>()),
  runActivityEffects: vi.fn(async () => ({ scoring: [], badges: [] })),
}));

import { createActivity } from "@/src/server/activities/service";
import { createRoutine, getRoutineForEditor } from "@/src/server/routines/service";
import { applyWorkoutToRoutine, getWorkoutRoutineChanges } from "./routine-changes";

async function trained() {
  const f = await workoutFixtures();
  const { routineId } = await createRoutine(f.user.id, {
    name: "A",
    exercises: [
      { exerciseId: f.bench.id, restSeconds: null, notes: "agarre ancho", sets: [target, target, target] },
      { exerciseId: f.row.id, restSeconds: null, notes: null, sets: [target] },
    ],
  });
  const before = await getRoutineForEditor(f.user.id, routineId);
  const [bench] = before.exercises;
  const { activityId } = await createActivity(f.user.id, workout(f.cat.id, routineId, [
    { exerciseId: f.bench.id, notes: "hoy costó", routineExerciseId: bench.id, sets: [done({ routineSetId: bench.sets[0].id, weightKg: 45 })] },
  ]));
  return { ...f, routineId, before, activityId };
}

describe("cambios del día en la rutina", () => {
  beforeEach(resetDb);

  it("guarda el peso nuevo y no borra ni las series sin tildar ni el ejercicio que no se hizo", async () => {
    const { user, routineId, before, activityId } = await trained();
    const seen = await getWorkoutRoutineChanges(user.id, activityId);
    expect(seen).toMatchObject({ routineId, routineName: "A", changes: [{ kind: "weight", exercise: "Press banca", set: "1", from: 40, to: 45 }] });
    expect(await applyWorkoutToRoutine(user.id, activityId, seen!.mark)).toMatchObject({ saved: true });
    const after = await getRoutineForEditor(user.id, routineId);
    expect(after.exercises.map((e) => e.sets.map((s) => [s.id, s.targetWeightKg]))).toEqual([
      [[before.exercises[0].sets[0].id, 45], [before.exercises[0].sets[1].id, 40], [before.exercises[0].sets[2].id, 40]],
      [[before.exercises[1].sets[0].id, 40]],
    ]);
    expect(after.exercises[0].notes).toBe("agarre ancho");
    // Repetirlo no cambia nada más.
    expect((await getWorkoutRoutineChanges(user.id, activityId))?.changes).toEqual([]);
  });

  it("si la rutina cambió después de verla, no escribe: devuelve los cambios de ahora", async () => {
    const { user, before, activityId } = await trained();
    const seen = (await getWorkoutRoutineChanges(user.id, activityId))!;
    const setId = before.exercises[0].sets[0].id;
    await prisma.routineSet.update({ where: { id: setId }, data: { targetWeightKg: 50 } });
    const r = await applyWorkoutToRoutine(user.id, activityId, seen.mark);
    expect(r).toMatchObject({ saved: false, changes: [{ kind: "weight", from: 50, to: 45 }] });
    const weight = async () => (await prisma.routineSet.findUniqueOrThrow({ where: { id: setId } })).targetWeightKg;
    expect(await weight()).toBe(50);
    // Confirmando lo nuevo, sí.
    expect(await applyWorkoutToRoutine(user.id, activityId, r.mark)).toMatchObject({ saved: true });
    expect(await weight()).toBe(45);
  });

  it("otra persona no lo ve ni lo aplica; sin rutina no hay nada para comparar", async () => {
    const { user, other, routineId, activityId } = await trained();
    expect(await getWorkoutRoutineChanges(other.id, activityId)).toBeNull();
    await expect(applyWorkoutToRoutine(other.id, activityId, "x")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await prisma.routine.delete({ where: { id: routineId } });
    expect(await getWorkoutRoutineChanges(user.id, activityId)).toBeNull();
  });
});
