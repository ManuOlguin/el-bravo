import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));

import { draftFromRoutine, toActivityInput, type WorkoutDraft } from "@/src/features/workout/state";
import { applyWorkoutToRoutine, getWorkoutRoutineChanges } from "@/src/features/workout/server/routine-changes";
import { getWorkoutDetail } from "@/src/features/workout/server/queries";
import { saveWorkoutAsRoutine } from "@/src/features/workout/server/save-as-routine";
import { addDays, localDateOf } from "@/src/lib/time";
import { createActivity, getActivityForEdit, updateActivity } from "@/src/server/activities/service";
import { copyRoutine, createRoutine, getPublicRoutine, getRoutineForEditor, setRoutineVisibility, updateRoutine } from "./service";

const superset = { group: 1, restSeconds: 75 };
const joined = (exerciseId: string) => ({ exerciseId, restSeconds: 60, notes: null, sets: [target, target], superset });
const groups = async (userId: string, routineId: string) => (await getRoutineForEditor(userId, routineId)).exercises.map((e) => e.superset);

async function setup() {
  const f = await workoutFixtures();
  const squat = await prisma.exercise.create({ data: { slug: "sentadilla", name: "Sentadilla" } });
  const { routineId } = await createRoutine(f.user.id, {
    name: "A",
    exercises: [joined(f.bench.id), joined(f.row.id), { exerciseId: squat.id, restSeconds: 90, notes: null, sets: [target] }],
  });
  return { ...f, squat, routineId };
}

/** La rutina entrenada entera, como la manda el teléfono. */
async function trained(f: Awaited<ReturnType<typeof setup>>) {
  const routine = await getRoutineForEditor(f.user.id, f.routineId);
  const draft: WorkoutDraft = { ...draftFromRoutine(routine, "live", { localDate: "2026-12-26", localTime: "18:00" }), activityCategoryId: f.cat.id, durationMinutes: 40 };
  const all = { ...draft, exercises: draft.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, completed: true })) })) };
  return createActivity(f.user.id, toActivityInput(all));
}

describe("superseries guardadas", () => {
  beforeEach(resetDb);

  it("la rutina las guarda con su descanso y sin tocar el de cada ejercicio; al editar se conservan o se separan", async () => {
    const f = await setup();
    expect(await groups(f.user.id, f.routineId)).toEqual([superset, superset, null]);
    const r = await getRoutineForEditor(f.user.id, f.routineId);
    expect(r.exercises.map((e) => e.restSeconds)).toEqual([60, 60, 90]);
    const exercises = r.exercises.map((e) => ({ ...e, exerciseId: e.exercise.id }));
    await updateRoutine(f.user.id, f.routineId, { name: "A", exercises });
    expect(await groups(f.user.id, f.routineId)).toEqual([superset, superset, null]);
    await updateRoutine(f.user.id, f.routineId, { name: "A", exercises: exercises.map((e) => ({ ...e, superset: null })) });
    expect(await groups(f.user.id, f.routineId)).toEqual([null, null, null]);
    expect((await getRoutineForEditor(f.user.id, f.routineId)).exercises.map((e) => e.restSeconds)).toEqual([60, 60, 90]);
  });

  it("no guarda una superserie de uno ni de ejercicios separados", async () => {
    const f = await setup();
    const { routineId } = await createRoutine(f.user.id, { name: "B", exercises: [joined(f.bench.id), { ...joined(f.squat.id), superset: null }, joined(f.row.id)] });
    expect(await groups(f.user.id, routineId)).toEqual([null, null, null]);
  });

  it("duplicar la propia y copiar la de otro las lleva; quien la mira también las ve", async () => {
    const f = await setup();
    const own = await copyRoutine(f.user.id, f.routineId);
    expect(await groups(f.user.id, own.routineId)).toEqual([superset, superset, null]);
    await setRoutineVisibility(f.user.id, f.routineId, "public");
    expect((await getPublicRoutine(f.other.id, f.routineId)).exercises.map((e) => e.superset)).toEqual([superset, superset, null]);
    const theirs = await copyRoutine(f.other.id, f.routineId);
    expect(await groups(f.other.id, theirs.routineId)).toEqual([superset, superset, null]);
  });

  it("el entrenamiento las recuerda: en el resumen, al editarlo y al llevar los cambios a la rutina", async () => {
    const f = await setup();
    const { activityId } = await trained(f);
    expect((await getWorkoutDetail(activityId))!.exercises.map((e) => e.supersetGroup)).toEqual([1, 1, null]);
    const { id, ...edit } = await getActivityForEdit(f.user.id, activityId);
    expect(id).toBe(activityId);
    edit.exercises[0].sets[0].reps = 12;
    await updateActivity(f.user.id, activityId, edit);
    expect((await getWorkoutDetail(activityId))!.exercises.map((e) => e.supersetGroup)).toEqual([1, 1, null]);

    const { changes, mark } = (await getWorkoutRoutineChanges(f.user.id, activityId))!;
    expect(changes.map((c) => c.kind)).toEqual(["reps"]);
    expect((await applyWorkoutToRoutine(f.user.id, activityId, mark)).saved).toBe(true);
    expect(await groups(f.user.id, f.routineId)).toEqual([superset, superset, null]);
  });

  it("guardar un entrenamiento como rutina las lleva", async () => {
    const f = await setup();
    const entry = (exerciseId: string, restSeconds: number) => ({ exerciseId, notes: null, supersetGroup: 1, sets: [done({ restSeconds })] });
    const { activityId } = await createActivity(f.user.id, workout(f.cat.id, null, [entry(f.bench.id, 60), entry(f.row.id, 45)]));
    const { routineId } = await saveWorkoutAsRoutine(f.user.id, activityId, "Nueva");
    expect(await groups(f.user.id, routineId)).toEqual([{ group: 1, restSeconds: 45 }, { group: 1, restSeconds: 45 }]);
  });

  it("los puntos son los mismos con y sin superserie", async () => {
    const f = await workoutFixtures();
    const today = localDateOf(new Date(), "America/Argentina/Buenos_Aires");
    const group = await prisma.group.create({ data: { name: "G", members: { create: [{ userId: f.user.id, role: "admin" }, { userId: f.other.id, role: "member" }] } } });
    await prisma.season.create({
      data: {
        groupId: group.id, name: "T", startDate: new Date(addDays(today, -7)), endDate: new Date(addDays(today, 30)),
        members: { create: [{ userId: f.user.id }, { userId: f.other.id }] }, categories: { create: { activityCategoryId: f.cat.id, weight: 1 } },
      },
    });
    const save = (userId: string, supersetGroup: number | null) =>
      createActivity(userId, workout(f.cat.id, null, [f.bench, f.row].map((e) => ({ exerciseId: e.id, notes: null, supersetGroup, sets: [done(), done(), done()] })), { clientRequestId: userId, localDate: addDays(today, -1) }));
    await save(f.user.id, 1);
    await save(f.other.id, null);
    expect((await prisma.activityExercise.findMany({ where: { activity: { userId: f.user.id } } })).map((e) => e.supersetGroup)).toEqual([1, 1]);

    const scored = async (userId: string) => ({
      entries: (await prisma.scoreEntry.findMany({ where: { userId }, orderBy: [{ kind: "asc" }, { points: "asc" }] })).map((e) => [e.kind, e.points, e.reason, e.detail]),
      total: (await prisma.seasonStanding.findFirstOrThrow({ where: { userId } })).points,
    });
    const together = await scored(f.user.id);
    expect(together.total).toBeGreaterThan(0);
    expect(together).toEqual(await scored(f.other.id));
  });
});
