import { describe, expect, it } from "vitest";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { changesSummary, changeText, mergeWorkoutIntoRoutine, offersRoutineChanges, routineFromWorkout, type DoneExercise } from "./routine-changes";
import { newDraft, workoutReducer } from "./state";

type PlanSet = RoutineForEditor["exercises"][number]["sets"][number];
const planSet = (id: string, over: Partial<PlanSet> = {}): PlanSet => ({
  id, kind: "normal", targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, restSeconds: null, ...over,
});
const exercise = (id: string, name: string) =>
  ({ id, name, nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, mediaUrl: null, primaryGroupKey: "chest" }) as RoutineForEditor["exercises"][number]["exercise"];

const routine: RoutineForEditor = {
  id: "r", name: "Empuje", notes: "nota de la rutina",
  exercises: [
    { id: "re1", exercise: exercise("bench", "Banca"), restSeconds: 90, notes: "agarre ancho", sets: [planSet("s1"), planSet("s2"), planSet("s3")] },
    { id: "re2", exercise: exercise("row", "Remo"), restSeconds: 60, notes: null, sets: [planSet("s4")] },
  ],
};
type DoneSet = DoneExercise["sets"][number];
const doneSet = (over: Partial<DoneSet> = {}): DoneSet => ({
  kind: "normal", reps: 10, durationSeconds: null, weightKg: 40, restSeconds: 90, completed: true, ...over,
});
const doneBench = (sets: DoneSet[]): DoneExercise => ({ exerciseId: "bench", exerciseName: "Banca", routineExerciseId: "re1", notes: "hoy costó", sets });

describe("mergeWorkoutIntoRoutine", () => {
  it("lo que no se hizo queda: ni la serie sin tildar ni el ejercicio sin hacer se borran", () => {
    const { changes, next } = mergeWorkoutIntoRoutine(routine, [doneBench([doneSet({ routineSetId: "s1", weightKg: 45 })])]);
    expect(changes).toEqual([{ kind: "weight", exercise: "Banca", set: "1", from: 40, to: 45 }]);
    expect(next.exercises.map((e) => e.sets.map((s) => [s.id, s.targetWeightKg]))).toEqual([[["s1", 45], ["s2", 40], ["s3", 40]], [["s4", 40]]]);
    expect(next.exercises[0]).toMatchObject({ id: "re1", notes: "agarre ancho", restSeconds: 90 });
    expect(next).toMatchObject({ name: "Empuje", notes: "nota de la rutina" });
  });

  it("hecha igual: sin cambios", () => {
    expect(mergeWorkoutIntoRoutine(routine, [doneBench([doneSet({ routineSetId: "s1" }), doneSet({ routineSetId: "s3" })])]).changes).toEqual([]);
  });

  it("un dato que hoy no se cargó no borra el de la rutina", () => {
    const { changes, next } = mergeWorkoutIntoRoutine(routine, [doneBench([doneSet({ routineSetId: "s1", weightKg: null })])]);
    expect(changes).toEqual([]);
    expect(next.exercises[0].sets[0].targetWeightKg).toBe(40);
  });

  it("serie y ejercicio agregados van al final, y aplicar dos veces no los suma dos veces", () => {
    const curl: DoneExercise = { exerciseId: "curl", exerciseName: "Curl", routineExerciseId: null, notes: null, sets: [doneSet({ weightKg: 12, restSeconds: 60 })] };
    const work = [doneBench([doneSet({ routineSetId: "s1" }), doneSet({ reps: 6, weightKg: 50 })]), curl];
    const first = mergeWorkoutIntoRoutine(routine, work);
    expect(first.changes).toEqual([
      { kind: "setsAdded", exercise: "Banca", from: 3, to: 4 },
      { kind: "exerciseAdded", exercise: "Curl" },
    ]);
    // La rutina como queda guardada: con ids nuevos en lo agregado.
    const saved: RoutineForEditor = {
      ...routine,
      exercises: first.next.exercises.map((e, i) => ({
        id: e.id ?? `new${i}`,
        exercise: [exercise("bench", "Banca"), exercise("row", "Remo"), exercise("curl", "Curl")][i],
        restSeconds: e.restSeconds,
        notes: e.notes ?? null,
        sets: e.sets.map((s, j) => ({ ...s, id: s.id ?? `new${i}-${j}` })),
      })),
    };
    expect(mergeWorkoutIntoRoutine(saved, work).changes).toEqual([]);
  });

  it("reps, tipo, bajadas y descanso", () => {
    const drops = [{ reps: 6, durationSeconds: null, weightKg: 30 }];
    const { changes, next } = mergeWorkoutIntoRoutine(routine, [doneBench([doneSet({ routineSetId: "s1", reps: 8, kind: "drop", drops, restSeconds: 120 })])]);
    expect(changes.map((c) => c.kind)).toEqual(["type", "reps", "drops", "rest"]);
    expect(next.exercises[0]).toMatchObject({ restSeconds: 120 });
    expect(next.exercises[0].sets[0]).toMatchObject({ id: "s1", kind: "drop", targetReps: 8, targetDrops: drops });
  });
});

describe("textos", () => {
  it("resumen y renglones", () => {
    const w = { kind: "weight", exercise: "Banca", set: "2", from: 40, to: 42.5 } as const;
    const r = { kind: "reps", exercise: "Banca", set: "1", from: 6, to: 8 } as const;
    expect([changesSummary([w]), changesSummary([w, w]), changesSummary([w, r]), changesSummary([r])]).toEqual([
      "cambiaste un peso", "cambiaste 2 pesos", "cambiaste 2 cosas", "cambiaste una cosa",
    ]);
    expect(changeText(w)).toEqual({ title: "Banca · serie 2", detail: "40 → 42,5 kg" });
    expect(changeText(r).detail).toBe("8 repeticiones en vez de 6");
    expect(changeText({ kind: "setsAdded", exercise: "Banca", from: 3, to: 4 }).detail).toBe("4 series en vez de 3");
    expect(changeText({ kind: "exerciseAdded", exercise: "Curl" }).title).toBe("Sumaste Curl");
  });
});

describe("offersRoutineChanges", () => {
  const empty = () => newDraft("log", { localDate: "2026-12-28", localTime: "10:00" });
  const legs: RoutineForEditor = { ...routine, id: "r2", name: "Piernas" };
  const squat = exercise("squat", "Sentadillas");

  it("con una rutina sola, y lo que se le sume a mano, sí", () => {
    const one = workoutReducer(empty(), { type: "appendRoutine", routine });
    expect(offersRoutineChanges(one)).toBe(true);
    expect(offersRoutineChanges(workoutReducer(one, { type: "addExercises", exercises: [squat] }))).toBe(true);
    expect(offersRoutineChanges(workoutReducer(empty(), { type: "loadRoutine", routine }))).toBe(true);
  });
  it("con dos rutinas, la misma dos veces o algo a mano antes, no", () => {
    const one = workoutReducer(empty(), { type: "appendRoutine", routine });
    for (const second of [legs, routine]) {
      const two = workoutReducer(one, { type: "appendRoutine", routine: second });
      expect(two.routineId).toBe("r");
      expect(offersRoutineChanges(two)).toBe(false);
    }
    const byHand = workoutReducer(empty(), { type: "addExercises", exercises: [squat] });
    expect(offersRoutineChanges(workoutReducer(byHand, { type: "appendRoutine", routine }))).toBe(false);
    expect(offersRoutineChanges(empty())).toBe(false);
  });
  it("si se quitó todo y se cargó otra, vuelve a ser una sola", () => {
    let d = workoutReducer(workoutReducer(empty(), { type: "appendRoutine", routine }), { type: "appendRoutine", routine: legs });
    for (const e of d.exercises) d = workoutReducer(d, { type: "removeExercise", key: e.key });
    expect(offersRoutineChanges(workoutReducer(d, { type: "appendRoutine", routine: legs }))).toBe(true);
  });
});

describe("routineFromWorkout", () => {
  it("los mismos ejercicios y series, en orden, con sus tipos; sin las notas del día ni enlaces", () => {
    const drops = [{ reps: 8, durationSeconds: null, weightKg: 30 }];
    const r = routineFromWorkout("Pecho", [
      doneBench([doneSet({ kind: "warmup", weightKg: 20 }), doneSet({ routineSetId: "x" }), doneSet({ kind: "drop", drops })]),
      { exerciseId: "plank", notes: null, sets: [doneSet({ reps: null, durationSeconds: 45, weightKg: null, restSeconds: null })] },
    ]);
    const set = { targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, targetDrops: undefined, restSeconds: null };
    expect(r).toEqual({
      name: "Pecho",
      exercises: [
        { exerciseId: "bench", notes: null, restSeconds: 90, sets: [{ ...set, kind: "warmup", targetWeightKg: 20 }, { ...set, kind: "normal" }, { ...set, kind: "drop", targetDrops: drops }] },
        { exerciseId: "plank", notes: null, restSeconds: null, sets: [{ ...set, kind: "normal", targetReps: null, targetDurationSeconds: 45, targetWeightKg: null }] },
      ],
    });
  });

  it("si las series descansaron distinto, cada una conserva el suyo", () => {
    const [e] = routineFromWorkout("Pecho", [doneBench([doneSet({ restSeconds: 60 }), doneSet({ restSeconds: 120 })])]).exercises;
    expect([e.restSeconds, e.sets.map((s) => s.restSeconds)]).toEqual([null, [60, 120]]);
  });
});
