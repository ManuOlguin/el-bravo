import { beforeEach, describe, expect, it } from "vitest";
import type { ExerciseSummary } from "@/src/features/exercises/types";
import { editorReducer, editorSnapshot } from "@/src/features/routines/editor";
import { matchImport, importDraftToRoutine } from "@/src/features/routines-share/match";
import { parseRoutineText, routineToText } from "@/src/features/routines-share/format";
import { activityInputSchema } from "@/src/schemas/workout";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { mergeWorkoutIntoRoutine, routineFromWorkout } from "./routine-changes";
import { draftFromActivity, draftFromRoutine, newDraft, setIdGenerator, toActivityInput, toRoutineInput, workoutReducer, type WorkoutAction, type WorkoutDraft } from "./state";

const NOW = { localDate: "2026-12-31", localTime: "10:00" };
const exercise = (id: string): ExerciseSummary => ({ id, name: `Ejercicio ${id}`, nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, primaryGroupKey: null, mediaUrl: null });
const set = { kind: "normal" as const, targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, restSeconds: null };
/** "A1 B1 C-" */
const routine = (text: string, id = "r"): RoutineForEditor => ({
  id, name: "R", notes: null,
  exercises: text.split(" ").map((t) => ({
    id: `${id}-${t[0]}`, exercise: exercise(t[0]), restSeconds: 60, notes: null, sets: [{ ...set, id: `${id}-${t[0]}-1` }, { ...set, id: `${id}-${t[0]}-2` }],
    superset: t[1] === "-" ? null : { group: Number(t[1]), restSeconds: 120 },
  })),
});
const act = (d: WorkoutDraft, ...actions: WorkoutAction[]) => actions.reduce(workoutReducer, d);
const groups = (d: WorkoutDraft) => d.exercises.map((e) => `${e.exercise.id}${e.superset?.group ?? "-"}`).join(" ");
const keyOf = (d: WorkoutDraft, id: string) => d.exercises.find((e) => e.exercise.id === id)!.key;

let n = 0;
beforeEach(() => {
  n = 0;
  setIdGenerator(() => `k${++n}`);
});

describe("de la rutina al entrenamiento y de vuelta", () => {
  it("en vivo, registrar y editar conservan las superseries", () => {
    for (const mode of ["live", "log", "plan"] as const) expect(groups(draftFromRoutine(routine("A3 B3 C-"), mode, NOW))).toBe("A1 B1 C-");
    const input = toRoutineInput(draftFromRoutine(routine("A3 B3 C-"), "plan", NOW));
    expect(input.exercises.map((e) => e.superset)).toEqual([{ group: 1, restSeconds: 120 }, { group: 1, restSeconds: 120 }, null]);
    expect(input.exercises.map((e) => e.restSeconds)).toEqual([60, 60, 60]);
  });

  it("sumar otra rutina no mezcla las superseries de las dos", () => {
    const d = act(draftFromRoutine(routine("A1 B1"), "log", NOW), { type: "appendRoutine", routine: routine("C1 D1", "s") });
    expect(groups(d)).toBe("A1 B1 C2 D2");
  });

  it("al terminar se guarda lo hecho: sin uno del medio siguen unidos los otros, y si queda uno solo va suelto", () => {
    const d = { ...draftFromRoutine(routine("A1 B1 C1 D2 E2"), "live", NOW), activityCategoryId: "cat", durationMinutes: 30 };
    const done = act(d, ...["A", "C", "E"].map((id): WorkoutAction => ({ type: "toggleSetDone", exerciseKey: keyOf(d, id), setKey: d.exercises.find((e) => e.exercise.id === id)!.sets[0].key, nowMs: 1 })));
    const input = toActivityInput(done);
    expect(input.exercises.map((e) => [e.exerciseId, e.supersetGroup])).toEqual([["A", 1], ["C", 1], ["E", null]]);
    // El descanso de cada serie se guarda como siempre: el de su ejercicio.
    expect(input.exercises[0].sets[0].restSeconds).toBe(60);

    const back = draftFromActivity({ ...input, id: "a" }, new Map(input.exercises.map((e) => [e.exerciseId, exercise(e.exerciseId)])));
    expect(groups(back)).toBe("A1 C1 E-");
  });

  it("un borrador guardado antes de que existieran se manda igual", () => {
    const d = { ...draftFromRoutine(routine("A- B-"), "log", NOW), activityCategoryId: "cat", durationMinutes: 30 };
    for (const e of d.exercises) delete e.superset;
    expect(toActivityInput(d).exercises.map((e) => e.supersetGroup)).toEqual([null, null]);
    expect(toRoutineInput(d).exercises.map((e) => e.superset)).toEqual([null, null]);
  });

  it("guardar los cambios en la rutina no la separa, y guardar como rutina la copia", () => {
    const r = routine("A1 B1 C-");
    const sets = [{ kind: "normal" as const, reps: 12, durationSeconds: null, weightKg: 40, restSeconds: 60, completed: true }];
    const { next, changes } = mergeWorkoutIntoRoutine(r, [{ exerciseId: "A", routineExerciseId: "r-A", supersetGroup: 1, notes: null, exerciseName: "A", sets: [{ ...sets[0], routineSetId: "r-A-1" }] }]);
    expect(changes.map((c) => c.kind)).toEqual(["reps"]);
    expect(next.exercises.map((e) => e.superset)).toEqual(r.exercises.map((e) => e.superset));
    const saved = routineFromWorkout("Nueva", [
      { exerciseId: "A", supersetGroup: 1, notes: null, sets },
      { exerciseId: "B", supersetGroup: 1, notes: null, sets: [{ ...sets[0], restSeconds: 45 }] },
    ]);
    expect(saved.exercises.map((e) => e.superset)).toEqual([{ group: 1, restSeconds: 45 }, { group: 1, restSeconds: 45 }]);
  });

  it("el esquema acepta entrenamientos sin el dato", () => {
    const { exercises } = activityInputSchema.parse({
      clientRequestId: "x", activityCategoryId: "c", localDate: "2026-12-31", localTime: "10:00", durationMinutes: 30,
      exercises: [{ exerciseId: "A", sets: [{ reps: 1 }] }],
    });
    expect(exercises[0].supersetGroup).toBeUndefined();
  });
});

describe("cambiar la lista", () => {
  const start = (text: string) => draftFromRoutine(routine(text), "plan", NOW);
  const move = (d: WorkoutDraft, id: string, dir: -1 | 1): WorkoutAction => ({ type: "moveExercise", key: keyOf(d, id), dir });

  it("pasar por el medio de una superserie, de a un paso, no la rompe", () => {
    const d = start("A1 B1 C-");
    expect(groups(act(d, move(d, "C", -1), move(d, "C", -1), { type: "settleSupersets" }))).toBe("C- A1 B1");
  });

  it("al soltarlo en el medio la deshace, y deshacer la devuelve", () => {
    const d = start("A1 B1 C-");
    const moved = act(d, move(d, "C", -1), { type: "settleSupersets" });
    expect(groups(moved)).toBe("A- C- B-");
    const undone = act(moved, move(d, "C", 1), { type: "restoreSupersets", supersets: Object.fromEntries(d.exercises.map((e) => [e.key, e.superset ?? null])) });
    expect(groups(undone)).toBe("A1 B1 C-");
  });

  it("darlos vuelta entre ellos no la rompe", () => {
    const d = start("A1 B1 C-");
    expect(groups(act(d, move(d, "A", 1), { type: "settleSupersets" }))).toBe("B1 A1 C-");
  });

  it("cambiar un ejercicio por otro lo deja en su lugar, unido", () => {
    const d = start("A1 B1");
    expect(groups(act(d, { type: "replaceExercise", key: keyOf(d, "A"), exercise: exercise("Z") }))).toBe("Z1 B1");
  });

  it("en el editor, el descanso de uno de la superserie es el de todos; unir y separar cuentan como cambios", () => {
    const d = start("A1 B1");
    const next = editorReducer(d, { type: "setRest", key: keyOf(d, "A"), seconds: 30 });
    expect(next.exercises.map((e) => [e.superset?.restSeconds, e.restSeconds])).toEqual([[30, 60], [30, 60]]);
    const photo = (x: WorkoutDraft) => editorSnapshot(x, "private");
    expect(photo(next)).not.toBe(photo(d));
    const split = act(d, { type: "splitAfter", key: keyOf(d, "A") });
    expect(photo(split)).not.toBe(photo(d));
    expect(photo(act(split, { type: "joinNext", key: keyOf(d, "A"), restSeconds: 120 }))).toBe(photo(d));
  });
});

describe("compartir como texto", () => {
  it("el que va unido al de arriba lleva un + y el descanso va una vez, en el último", () => {
    const text = routineToText(routine("A1 B1 C1 D- E2 F2"));
    expect(text.split("\n").slice(2, 8)).toEqual([
      "Ejercicio A — 2×10 @ 40 kg",
      "+ Ejercicio B — 2×10 @ 40 kg",
      "+ Ejercicio C — 2×10 @ 40 kg · desc 120s",
      "Ejercicio D — 2×10 @ 40 kg · desc 60s",
      "Ejercicio E — 2×10 @ 40 kg",
      "+ Ejercicio F — 2×10 @ 40 kg · desc 120s",
    ]);
    const back = importDraftToRoutine(matchImport(parseRoutineText(text), []));
    expect(back.exercises.map((e) => e.exercise.name.at(-1))).toEqual(["A", "B", "C", "D", "E", "F"]);
    const d = act(newDraft("plan", NOW), { type: "loadRoutine", routine: back });
    expect(d.exercises.map((e) => e.superset ?? null)).toEqual([...Array(3).fill({ group: 1, restSeconds: 120 }), null, ...Array(2).fill({ group: 2, restSeconds: 120 })]);
  });

  it("sin descanso también va y vuelve", () => {
    const r = routine("A1 B1");
    for (const e of r.exercises) e.superset!.restSeconds = 0;
    const back = importDraftToRoutine(matchImport(parseRoutineText(routineToText(r)), []));
    expect(back.exercises[1].superset).toMatchObject({ restSeconds: 0 });
  });

  it("una lista con + de viñeta no es una superserie", () => {
    const p = parseRoutineText("Piernas\n+ Sentadilla - 3x10\n+ Prensa - 3x10");
    expect(p.exercises.map((e) => e.supersetGroup)).toEqual([undefined, undefined]);
  });
});
