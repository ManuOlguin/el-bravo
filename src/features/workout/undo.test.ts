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

const three = () => workoutReducer(start(), { type: "addExercises", exercises: [{ ...bench, id: "curl", name: "Curl" }] });
const joined = (d: WorkoutDraft) => d.exercises.map((e) => e.superset?.group ?? 0).join("");
const act = (d: WorkoutDraft, ...actions: WorkoutAction[]) => actions.reduce(workoutReducer, d);

it("deshacer unir y separar", () => {
  const before = three();
  const [a, b] = before.exercises.map((e) => e.key);
  const join: WorkoutAction = { type: "joinNext", key: a };
  const two = act(before, join);
  expect(joined(two)).toBe("110");
  expect(joined(act(two, undoRemoval(before, join)!))).toBe("000");

  // Con el tercero sumado mientras tanto, deshacer el primero suelta solo ese.
  expect(joined(act(two, { type: "joinNext", key: b }, undoRemoval(before, join)!))).toBe("022");

  // Separar y deshacer conserva el descanso que se había elegido.
  const timed = act(two, { type: "setSupersetRest", key: a, seconds: 45 });
  const split: WorkoutAction = { type: "splitAfter", key: a };
  const back = act(timed, split, undoRemoval(timed, split)!);
  expect(back.exercises.map((e) => e.superset?.restSeconds)).toEqual([45, 45, undefined]);
  expect(back.exercises.map((e) => e.restSeconds)).toEqual(before.exercises.map((e) => e.restSeconds));

  // Donde no cambia nada, no hay nada que deshacer.
  expect(undoRemoval(two, join)).toBeNull();
  expect(undoRemoval(before, split)).toBeNull();
});

it("quitar uno de la superserie y deshacer la vuelve a armar", () => {
  const list = three();
  const [a, b] = list.exercises.map((e) => e.key);
  const two = act(list, { type: "joinNext", key: a });
  const remove: WorkoutAction = { type: "removeExercise", key: b };
  expect(joined(act(two, remove))).toBe("00");
  expect(joined(act(two, remove, undoRemoval(two, remove)!))).toBe("110");
  // Si el que quedó se unió con otro, el que vuelve no lo saca de ahí.
  expect(joined(act(two, remove, { type: "joinNext", key: a }, undoRemoval(two, remove)!))).toBe("111");
  // De tres, quedan dos.
  const all = act(two, { type: "joinNext", key: b });
  expect(joined(act(all, remove))).toBe("11");
  expect(joined(act(all, remove, undoRemoval(all, remove)!))).toBe("111");
});
