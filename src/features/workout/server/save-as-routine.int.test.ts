import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";
import { prisma, resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/activities/effects", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/effects")>()),
  runActivityEffects: vi.fn(async () => ({ scoring: [], badges: [] })),
}));

import { saveWorkoutAsRoutineAction } from "@/src/server/actions/routines";
import { createActivity } from "@/src/server/activities/service";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { createRoutine, getRoutineForEditor } from "@/src/server/routines/service";
import { getWorkoutDetail } from "./queries";

const as = async (u: { id: string; email: string }) => cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
const offered = async (id: string) => (await getWorkoutDetail(id))?.canBecomeRoutine;

describe("guardar un entrenamiento en blanco como rutina", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
  });

  it("crea una rutina privada con los ejercicios y las series, y el entrenamiento queda como estaba", async () => {
    const f = await workoutFixtures();
    const drops = [{ reps: 6, durationSeconds: null, weightKg: 30 }];
    const { activityId } = await createActivity(f.user.id, workout(f.cat.id, null, [
      { exerciseId: f.row.id, notes: "hoy costó", sets: [done({ kind: "warmup", weightKg: 20, restSeconds: 90 }), done({ kind: "drop", drops, restSeconds: 90 })] },
      { exerciseId: f.bench.id, notes: null, sets: [done({ kind: "failure" })] },
    ]));
    expect(await offered(activityId)).toBe(true);
    await as(f.user);
    const r = await saveWorkoutAsRoutineAction(activityId, "  Espalda y pecho ");
    if (!r.ok) throw new Error(r.error);
    expect(r.data.name).toBe("Espalda y pecho");
    const routine = await getRoutineForEditor(f.user.id, r.data.routineId);
    expect(routine).toMatchObject({ name: "Espalda y pecho", notes: null, visibility: "private" });
    expect(routine.exercises.map((e) => [e.exercise.id, e.restSeconds, e.notes, e.sets.map((s) => [s.kind, s.targetReps, s.targetWeightKg])])).toEqual([
      [f.row.id, 90, null, [["warmup", 10, 20], ["drop", 10, 40]]],
      [f.bench.id, null, null, [["failure", 10, 40]]],
    ]);
    expect(routine.exercises[0].sets[1].targetDrops).toEqual(drops);
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).routineId).toBeNull();
  });

  it("no se ofrece ni se acepta si salió de una rutina (aunque después se borre) o no tiene ejercicios", async () => {
    const f = await workoutFixtures();
    const { routineId } = await createRoutine(f.user.id, { name: "A", exercises: [{ exerciseId: f.bench.id, restSeconds: null, notes: null, sets: [target] }] });
    const [bench] = (await getRoutineForEditor(f.user.id, routineId)).exercises;
    const fromRoutine = await createActivity(f.user.id, workout(f.cat.id, routineId, [
      { exerciseId: f.bench.id, notes: null, routineExerciseId: bench.id, sets: [done({ routineSetId: bench.sets[0].id })] },
    ]));
    const empty = await createActivity(f.user.id, workout(f.cat.id, null, [], { clientRequestId: "r2" }));
    await as(f.user);
    const refused = async (id: string) => {
      expect(await offered(id)).toBe(false);
      expect((await saveWorkoutAsRoutineAction(id, "B")).ok).toBe(false);
    };
    await refused(fromRoutine.activityId);
    await refused(empty.activityId);
    await prisma.routine.delete({ where: { id: routineId } });
    await refused(fromRoutine.activityId);
    expect(await prisma.routine.count()).toBe(0);
  });

  it("otra persona no puede, y sin nombre no se guarda", async () => {
    const f = await workoutFixtures();
    const { activityId } = await createActivity(f.user.id, workout(f.cat.id, null, [{ exerciseId: f.bench.id, notes: null, sets: [done()] }]));
    await as(f.other);
    expect((await saveWorkoutAsRoutineAction(activityId, "Robada")).ok).toBe(false);
    await as(f.user);
    expect(await saveWorkoutAsRoutineAction(activityId, "   ")).toMatchObject({ ok: false, error: "Poné un nombre a la rutina" });
    expect((await saveWorkoutAsRoutineAction(activityId, "x".repeat(101))).ok).toBe(false);
    expect(await prisma.routine.count()).toBe(0);
  });
});
