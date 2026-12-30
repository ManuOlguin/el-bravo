import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/activities/effects", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/effects")>()),
  runActivityEffects: vi.fn(async () => ({ scoring: [], badges: [] })),
}));

import { getRoutineNotesLog, getRoutineSetHistory } from "@/src/features/workout/server/history";
import type { RoutineInput } from "@/src/schemas/routine";
import { createActivity } from "@/src/server/activities/service";
import { createRoutine, getRoutineForEditor, updateRoutine } from "./service";

type Exercise = RoutineInput["exercises"][number];

/** Una rutina con banca (55, 60 y 65 kg hechos) y remo (30 y 35), cada uno con su nota de ese día. */
async function trained() {
  const { user, cat, bench, row } = await workoutFixtures();
  const { routineId } = await createRoutine(user.id, {
    name: "A",
    exercises: [
      { exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target, target] },
      { exerciseId: row.id, restSeconds: 60, notes: null, sets: [target, target] },
    ],
  });
  const read = async () => (await getRoutineForEditor(user.id, routineId)).exercises;
  const [b, r] = await read();
  await createActivity(user.id, workout(cat.id, routineId, [
    { exerciseId: bench.id, notes: "cuidar las muñecas", routineExerciseId: b.id, sets: [55, 60, 65].map((weightKg, i) => done({ routineSetId: b.sets[i].id, weightKg })) },
    { exerciseId: row.id, notes: "sin balanceo", routineExerciseId: r.id, sets: [30, 35].map((weightKg, i) => done({ routineSetId: r.sets[i].id, weightKg })) },
  ]));

  /** Lo que manda el editor si no se toca nada: cada ejercicio y cada serie con su id. */
  const same = (e: typeof b): Exercise => ({ id: e.id, exerciseId: e.exercise.id, restSeconds: e.restSeconds, notes: e.notes, sets: e.sets });
  const save = async (exercises: Exercise[]) => {
    await updateRoutine(user.id, routineId, { name: "A", exercises });
    return read();
  };
  /** Kilos hechos en cada serie y notas, pedidos con los ids que la rutina tiene AHORA. */
  const history = async () => {
    const notes = await getRoutineNotesLog(user.id, routineId);
    return Promise.all((await read()).map(async (e) => ({
      kilos: await Promise.all(e.sets.map(async (s) => (await getRoutineSetHistory(user.id, s.id!)).map((h) => h.weightKg))),
      notes: (notes[e.id!] ?? []).map((n) => n.note),
    })));
  };
  return { bench: b, row: r, same, save, history };
}

const ids = (exercises: { id?: string; sets: { id?: string }[] }[]) => exercises.map((e) => ({ id: e.id, sets: e.sets.map((s) => s.id) }));
const BENCH = { kilos: [[55], [60], [65]], notes: ["cuidar las muñecas"] };
const ROW = { kilos: [[30], [35]], notes: ["sin balanceo"] };

describe("editar una rutina conserva su historial", () => {
  beforeEach(resetDb);

  it("reordenar los ejercicios", async () => {
    const { bench, row, same, save, history } = await trained();
    expect(ids(await save([same(row), same(bench)]))).toEqual(ids([row, bench]));
    expect(await history()).toEqual([ROW, BENCH]);
  });

  it("cambiar el tipo de una serie", async () => {
    const { bench, row, same, save, history } = await trained();
    const [s1, s2, s3] = bench.sets;
    const after = await save([{ ...same(bench), sets: [{ ...s1, kind: "warmup" }, s2, s3] }, same(row)]);
    expect(after[0].sets.map((s) => s.kind)).toEqual(["warmup", "normal", "normal"]);
    expect(ids(after)).toEqual(ids([bench, row]));
    expect(await history()).toEqual([BENCH, ROW]);
  });

  it("borrar la serie del medio: las otras dos siguen siendo las suyas", async () => {
    const { bench, row, same, save, history } = await trained();
    const sets = [bench.sets[0], bench.sets[2]];
    expect(ids(await save([{ ...same(bench), sets }, same(row)]))).toEqual(ids([{ ...bench, sets }, row]));
    expect(await history()).toEqual([{ ...BENCH, kilos: [[55], [65]] }, ROW]);
  });

  it("agregar una serie al final: las de antes quedan y la nueva empieza vacía", async () => {
    const { bench, row, same, save, history } = await trained();
    const after = await save([{ ...same(bench), sets: [...bench.sets, { ...target, id: null }] }, same(row)]);
    expect(ids([{ ...after[0], sets: after[0].sets.slice(0, 3) }, after[1]])).toEqual(ids([bench, row]));
    expect(bench.sets.map((s) => s.id)).not.toContain(after[0].sets[3].id);
    expect(await history()).toEqual([{ ...BENCH, kilos: [[55], [60], [65], []] }, ROW]);
  });

  it("cambiar el descanso", async () => {
    const { bench, row, same, save, history } = await trained();
    const after = await save([{ ...same(bench), restSeconds: 120 }, same(row)]);
    expect(after[0].restSeconds).toBe(120);
    expect(ids(after)).toEqual(ids([bench, row]));
    expect(await history()).toEqual([BENCH, ROW]);
  });

  it("reemplazar un ejercicio: el nuevo empieza de cero y el otro no se entera", async () => {
    const { bench, row, same, save, history } = await trained();
    // Aunque lleguen los ids viejos, es otro ejercicio.
    const after = await save([{ ...same(bench), exerciseId: row.exercise.id }, same(row)]);
    expect(after[0].id).not.toBe(bench.id);
    for (const s of after[0].sets) expect(bench.sets.map((x) => x.id)).not.toContain(s.id);
    expect(ids([after[1]])).toEqual(ids([row]));
    expect(await history()).toEqual([{ kilos: [[], [], []], notes: [] }, ROW]);
  });
});
