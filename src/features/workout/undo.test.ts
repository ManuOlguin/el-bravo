import { expect, it } from "vitest";
import type { ExerciseSummary } from "@/src/features/exercises/types";
import { newDraft, workoutReducer, type WorkoutAction, type WorkoutDraft } from "./state";
import { undoRemoval } from "./undo";

const bench = { id: "bench", name: "Banca", measureType: "reps", tracksWeight: true } as unknown as ExerciseSummary;
const row = { ...bench, id: "row", name: "Remo" };
const start = () =>
  workoutReducer(newDraft("live", { localDate: "2026-12-28", localTime: "10:00" }), { type: "addExercises", exercises: [bench, row] });
const names = (d: WorkoutDraft) => d.exercises.map((e) => e.exercise.name);

it("deshacer un ejercicio quitado lo devuelve a su lugar y conserva lo que se tildó mientras tanto", () => {
  const before = start();
  const [a, b] = before.exercises;
  const remove: WorkoutAction = { type: "removeExercise", key: a.key };
  const undo = undoRemoval(before, remove)!;
  let d = workoutReducer(before, remove);
  expect(names(d)).toEqual(["Remo"]);
  d = workoutReducer(d, { type: "toggleSetDone", exerciseKey: b.key, setKey: b.sets[0].key, nowMs: 1 });
  d = workoutReducer(d, undo);
  expect(names(d)).toEqual(["Banca", "Remo"]);
  expect(d.exercises[1].sets[0].completed).toBe(true);
  // Dos toques en "Deshacer" no lo duplican.
  expect(workoutReducer(d, undo)).toEqual(d);
});

it("deshacer una serie quitada la devuelve a su lugar", () => {
  const before = start();
  const a = before.exercises[0];
  const remove: WorkoutAction = { type: "removeSet", exerciseKey: a.key, setKey: a.sets[1].key };
  const undo = undoRemoval(before, remove)!;
  const d = workoutReducer(workoutReducer(before, remove), undo);
  expect(d).toEqual(before);
  expect(workoutReducer(d, undo)).toEqual(before);
});

it("si la lista cambió mientras tanto, vuelve detrás del más cercano de los que tenía adelante", () => {
  const before = workoutReducer(start(), { type: "addExercises", exercises: [{ ...bench, id: "curl", name: "Curl" }] });
  const [a, b, c] = before.exercises;
  const undo = undoRemoval(before, { type: "removeExercise", key: b.key })!;
  expect(undo).toEqual({ type: "restoreExercise", exercise: b, before: [a.key] });
  let d = workoutReducer(before, { type: "removeExercise", key: b.key });
  d = workoutReducer(d, { type: "moveExercise", key: c.key, dir: -1 });
  expect(names(workoutReducer(d, undo))).toEqual(["Curl", "Banca", "Remo"]);

  // Con las series, igual: se quitó también la de adelante y se sumó una al final.
  const [s1, s2, s3] = a.sets;
  const undoSet = undoRemoval(before, { type: "removeSet", exerciseKey: a.key, setKey: s2.key })!;
  expect(undoSet).toEqual({ type: "restoreSet", exerciseKey: a.key, set: s2, before: [s1.key] });
  let e = workoutReducer(before, { type: "removeSet", exerciseKey: a.key, setKey: s2.key });
  e = workoutReducer(e, { type: "removeSet", exerciseKey: a.key, setKey: s1.key });
  expect(workoutReducer(e, undoSet).exercises[0].sets.map((s) => s.key)).toEqual([s2.key, s3.key]);
});
