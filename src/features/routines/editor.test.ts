import { describe, expect, it } from "vitest";
import type { ExerciseSummary } from "@/src/features/exercises/types";
import { draftFromRoutine, newDraft, toRoutineInput, workoutReducer, type WorkoutDraft, type WorkoutDraftError } from "@/src/features/workout/state";
import { undoRemoval } from "@/src/features/workout/undo";
import { editorReducer, editorSnapshot, invalidText, KIND_OPTIONS, missingToSave, restHeader, restOptions, sharedRest } from "./editor";

const bench: ExerciseSummary = {
  id: "bench", name: "Press banca", nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, primaryGroupKey: "chest", mediaUrl: null,
};
const empty = () => newDraft("plan", { localDate: "1970-01-01", localTime: "00:00" });
const withBench = (): WorkoutDraft => workoutReducer(empty(), { type: "addExercises", exercises: [bench] });
const named = (d: WorkoutDraft, value: string) => workoutReducer(d, { type: "setField", field: "routineName", value });

describe("cambios sin guardar", () => {
  it("dos borradores iguales con claves distintas no tienen cambios", () => {
    expect(editorSnapshot(withBench(), "private")).toBe(editorSnapshot(withBench(), "private"));
  });
  it("detecta nombre, notas, visibilidad, ejercicios, orden, descanso y series", () => {
    const base = withBench();
    const [e] = base.exercises;
    const saved = editorSnapshot(base, "private");
    const changed = [
      named(base, "Empuje"),
      workoutReducer(base, { type: "setField", field: "notes", value: "x" }),
      workoutReducer(base, { type: "addExercises", exercises: [bench] }),
      workoutReducer(base, { type: "updateExercise", key: e.key, patch: { restSeconds: 45 } }),
      workoutReducer(base, { type: "updateExercise", key: e.key, patch: { notes: "codos" } }),
      workoutReducer(base, { type: "addSet", exerciseKey: e.key }),
      workoutReducer(base, { type: "updateSet", exerciseKey: e.key, setKey: e.sets[0].key, patch: { weightKg: 80 } }),
      workoutReducer(base, { type: "updateSet", exerciseKey: e.key, setKey: e.sets[0].key, patch: { kind: "drop" } }),
    ];
    for (const d of changed) expect(editorSnapshot(d, "private")).not.toBe(saved);
    expect(editorSnapshot(base, "public")).not.toBe(saved);
  });
  it("volver a dejarlo como estaba no es un cambio", () => {
    const base = named(withBench(), "A");
    expect(editorSnapshot(named(named(base, "B"), "A"), "private")).toBe(editorSnapshot(base, "private"));
  });
});

/** Como llega del servidor: cada ejercicio y cada serie con su id. */
const row: ExerciseSummary = { ...bench, id: "row", name: "Remo" };
const stored = (rest: number | null = 90, own: (number | null)[] = [null, null, null]): WorkoutDraft =>
  draftFromRoutine(
    {
      id: "r", name: "A", notes: null,
      exercises: [bench, row].map((exercise) => ({
        id: `re-${exercise.id}`, exercise, restSeconds: rest, notes: null,
        sets: own.map((restSeconds, i) => ({ id: `${exercise.id}-${i + 1}`, kind: "normal", targetReps: 8, targetDurationSeconds: null, targetWeightKg: 60, restSeconds })),
      })),
    },
    "plan",
    { localDate: "1970-01-01", localTime: "00:00" }
  );

describe("cambiar un ejercicio", () => {
  it("por el mismo no hace nada: conserva los ids, y con ellos el historial y las notas", () => {
    const base = stored();
    expect(editorReducer(base, { type: "replaceExercise", key: base.exercises[0].key, exercise: { ...bench } })).toBe(base);
  });
  it("por otro empieza de cero, y solo ese", () => {
    const base = stored();
    const next = editorReducer(base, { type: "replaceExercise", key: base.exercises[0].key, exercise: { ...bench, id: "incline" } });
    expect(next.exercises[0].routineExerciseId).toBeNull();
    expect(next.exercises[1]).toBe(base.exercises[1]);
  });
});

describe("deshacer lo que se quitó", () => {
  const steps = (d: WorkoutDraft, ...actions: Parameters<typeof editorReducer>[1][]) => actions.reduce(editorReducer, d);

  it("repone la serie en su lugar, con su id, y no toca lo que editaste después", () => {
    const base = stored();
    const [e] = base.exercises;
    const remove = { type: "removeSet", exerciseKey: e.key, setKey: e.sets[1].key } as const;
    const next = steps(base, remove, { type: "updateSet", exerciseKey: e.key, setKey: e.sets[0].key, patch: { weightKg: 80 } }, undoRemoval(base, remove)!);
    expect(next.exercises[0].sets).toEqual([{ ...e.sets[0], weightKg: 80 }, e.sets[1], e.sets[2]]);
  });
  it("repone el ejercicio en su lugar con sus series", () => {
    const base = stored();
    const remove = { type: "removeExercise", key: base.exercises[0].key } as const;
    const next = steps(base, remove, { type: "setField", field: "routineName", value: "B" }, { type: "addExercises", exercises: [bench] }, undoRemoval(base, remove)!);
    expect(next.routineName).toBe("B");
    expect(next.exercises.map((e) => e.key).slice(0, 2)).toEqual(base.exercises.map((e) => e.key));
    expect(next.exercises[0]).toEqual(base.exercises[0]);
    expect(next.exercises).toHaveLength(3);
  });
  it("si se quitó también el vecino, queda donde corresponde", () => {
    const base = stored();
    const { key: exerciseKey, sets } = base.exercises[0];
    const remove = (i: number) => ({ type: "removeSet", exerciseKey, setKey: sets[i].key }) as const;
    const without1 = editorReducer(base, remove(1));
    const next = steps(without1, remove(0), undoRemoval(base, remove(1))!, undoRemoval(without1, remove(0))!);
    expect(next.exercises[0].sets).toEqual(sets);
  });
  it("dos veces no duplica, y sin el ejercicio la serie no vuelve", () => {
    const base = stored();
    const [e] = base.exercises;
    const remove = { type: "removeSet", exerciseKey: e.key, setKey: e.sets[2].key } as const;
    const undo = undoRemoval(base, remove)!;
    expect(steps(base, remove, undo, undo).exercises[0].sets).toEqual(e.sets);
    const gone = steps(base, remove, { type: "removeExercise", key: e.key });
    expect(editorReducer(gone, undo).exercises).toEqual([base.exercises[1]]);
  });
});

describe("qué falta para guardar", () => {
  it("nombre y ejercicio", () => {
    expect(missingToSave(empty())).toBe("un nombre y al menos un ejercicio");
    expect(missingToSave(named(empty(), "  "))).toBe("un nombre y al menos un ejercicio");
    expect(missingToSave(named(empty(), "A"))).toBe("al menos un ejercicio");
    expect(missingToSave(withBench())).toBe("un nombre");
    expect(missingToSave(named(withBench(), "A"))).toBeNull();
  });
});

describe("descanso de un ejercicio con series que traen el suyo", () => {
  const first = (d: WorkoutDraft) => d.exercises[0];
  const setRest = (d: WorkoutDraft, seconds: number) => editorReducer(d, { type: "setRest", key: first(d).key, seconds });
  const own = (d: WorkoutDraft) => first(d).sets.map((s) => s.restSeconds);

  it("dice el que se usa al entrenar, no el del ejercicio", () => {
    expect(sharedRest(first(stored(90)))).toBe(90);
    expect(sharedRest(first(stored(null)))).toBeNull();
    expect(sharedRest(first(stored(90, [120, 120, 120])))).toBe(120);
    expect(sharedRest(first(stored(null, [90, null, null])))).toBe(90);
  });
  it("si no son iguales, varía por serie", () => {
    expect(sharedRest(first(stored(90, [60, 120, null])))).toBe("varies");
    expect(sharedRest(first(stored(90, [null, 0, null])))).toBe("varies");
    expect(restHeader("varies")).toBe("Descanso: varía por serie");
  });
  it("elegir el que ya estaba marcado no toca nada", () => {
    for (const d of [stored(120), stored(90, [120, 120, 120])]) expect(setRest(d, 120)).toBe(d);
  });
  it("elegir otro, o uno cuando varía, lo unifica solo en ese ejercicio", () => {
    for (const d of [stored(90, [60, 120, null]), stored(90, [120, 120, 120]), stored(120, [120, 60, null])]) {
      const next = setRest(d, 90);
      expect(sharedRest(first(next))).toBe(90);
      expect(own(next)).toEqual([null, null, null]);
      expect(next.exercises[1]).toBe(d.exercises[1]);
    }
  });
});

describe("error de validación", () => {
  const d = stored();
  it("dice en qué ejercicio, y en qué serie si es de una", () => {
    expect(invalidText({ "exercises.1.sets": ["Máximo 30 series por ejercicio"] }, d)).toBe("Remo: Máximo 30 series por ejercicio");
    expect(invalidText({ "exercises.0.sets.1.targetWeightKg": ["El peso no puede ser negativo"] }, d)).toBe("Press banca, serie 2: El peso no puede ser negativo");
  });
  it("los topes también están en español", () => {
    const [e] = d.exercises;
    const over = (patch: Partial<(typeof e.sets)[number]>) => {
      try {
        toRoutineInput({ ...d, exercises: [{ ...e, sets: [{ ...e.sets[0], ...patch }] }] });
      } catch (x) {
        return invalidText((x as WorkoutDraftError).fieldErrors, d);
      }
    };
    expect(over({ reps: 5000 })).toBe("Press banca, serie 1: Máximo 1000 repeticiones");
    expect(over({ weightKg: 5000 })).toBe("Press banca, serie 1: Máximo 1000 kg");
    expect(over({ durationSeconds: 99999 })).toBe("Press banca, serie 1: Máximo 10 horas");
    expect(over({ restSeconds: 9999 })).toBe("Press banca, serie 1: Descanso: máximo 1 hora");
  });
  it("lo de toda la rutina va solo, y sin errores no dice nada", () => {
    expect(invalidText({ name: ["Nombre demasiado largo"] }, d)).toBe("Nombre demasiado largo");
    expect(invalidText({ exercises: ["Máximo 40 ejercicios"] }, d)).toBe("Máximo 40 ejercicios");
    expect(invalidText({}, d)).toBeNull();
    expect(invalidText(undefined, d)).toBeNull();
  });
});

describe("descanso", () => {
  it("los de producción, y el actual si no está en la lista", () => {
    expect(restOptions(90).map((o) => o.seconds)).toEqual([0, 30, 45, 60, 90, 120, 180, 240]);
    expect(restOptions(150).map((o) => o.label)).toEqual(["Sin descanso", "0:30", "0:45", "1:00", "1:30", "2:00", "2:30", "3:00", "4:00"]);
  });
  it("encabezado", () => expect([null, 0, 45, 120].map(restHeader)).toEqual(["Descanso 1:30", "Sin descanso", "Descanso 0:45", "Descanso 2:00"]));
});

it("la hoja del tipo de serie dice qué es el calentamiento", () => {
  expect(KIND_OPTIONS.find((k) => k.kind === "warmup")?.detail).toBe("Liviana, para entrar en calor.");
});
