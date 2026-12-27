import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/activities/effects", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/effects")>()),
  runActivityEffects: vi.fn(async () => ({ scoring: [], badges: [] })),
}));

import { createActivity } from "@/src/server/activities/service";
import { createRoutine, getRoutineForEditor } from "@/src/server/routines/service";
import { getRoutineNotesLog, getRoutineSetHistory } from "./history";

describe("historial por serie y notas de una rutina", () => {
  beforeEach(resetDb);

  it("historial de una serie: la más nueva primero, sin otras rutinas, series ni usuarios", async () => {
    const { user, other, cat, bench } = await workoutFixtures();
    const make = async (name: string) => {
      const { routineId } = await createRoutine(user.id, { name, exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] }] });
      return { routineId, re: (await getRoutineForEditor(user.id, routineId)).exercises[0] };
    };
    const a = await make("A");
    const b = await make("B");
    const drops = [{ reps: 6, durationSeconds: null, weightKg: 30 }];
    const train = (r: typeof a, localDate: string, kg: number) =>
      createActivity(user.id, workout(cat.id, r.routineId, [{ exerciseId: bench.id, notes: null, routineExerciseId: r.re.id, sets: [
        done({ routineSetId: r.re.sets[0].id, weightKg: kg, kind: "drop", drops }), done({ routineSetId: r.re.sets[1].id, weightKg: kg + 5 }),
      ] }], { clientRequestId: `${r.routineId}-${localDate}`, localDate }));
    await train(a, "2026-12-01", 40);
    await train(a, "2026-12-08", 42.5);
    await train(b, "2026-12-09", 100);
    const first = a.re.sets[0].id!;
    const h = await getRoutineSetHistory(user.id, first);
    expect(h.map((x) => [x.localDate, x.kind, x.weightKg, x.drops])).toEqual([["2026-12-08", "drop", 42.5, drops], ["2026-12-01", "drop", 40, drops]]);
    expect(await getRoutineSetHistory(other.id, first)).toEqual([]);
    expect(await getRoutineSetHistory(user.id, first, 1)).toHaveLength(1);
  });

  it("notas: por ejercicio, la más nueva primero, sin vacías ni copias de la nota base", async () => {
    const { user, other, cat, bench } = await workoutFixtures();
    const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: "Agarre ancho", sets: [target] }] });
    const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
    for (const [localDate, notes] of [["2026-12-01", "Agarre ancho"], ["2026-12-05", null], ["2026-12-08", "cuidar las muñecas"], ["2026-12-15", "subir a 45"]] as const) {
      await createActivity(user.id, workout(cat.id, routineId, [{ exerciseId: bench.id, notes, routineExerciseId: re.id, sets: [done()] }], { clientRequestId: localDate, localDate }));
    }
    const log = await getRoutineNotesLog(user.id, routineId);
    expect(Object.keys(log)).toEqual([re.id]);
    expect(log[re.id!].map((n) => [n.localDate, n.note])).toEqual([["2026-12-15", "subir a 45"], ["2026-12-08", "cuidar las muñecas"]]);
    expect(await getRoutineNotesLog(other.id, routineId)).toEqual({});
  });
});
