import { describe, expect, it } from "vitest";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { newDraft, workoutReducer, type WorkoutDraft } from "../state";
import { edgeSpeed, moved, placeUnder, slotAt, stepsBack, stepsTo, type Step } from "./order";

const draft = (): WorkoutDraft =>
  workoutReducer(newDraft("live", { localDate: "2027-01-04", localTime: "19:00", nowMs: 0 }), {
    type: "addExercises",
    exercises: ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id, measureType: "reps", tracksWeight: true }) as unknown as RoutineForEditor["exercises"][number]["exercise"]),
  });
const keysOf = (d: WorkoutDraft) => d.exercises.map((e) => e.key);
const ids = (d: WorkoutDraft) => d.exercises.map((e) => e.exercise.id).join("");
const run = (d: WorkoutDraft, steps: Step[]) => steps.reduce((s, x) => workoutReducer(s, { type: "moveExercise", ...x }), d);

describe("llevar un ejercicio a un lugar, con el `moveExercise` de siempre", () => {
  it.each([
    [3, 0, "dabce"],
    [0, 4, "bcdea"],
    [1, 2, "acbde"],
    [2, 2, "abcde"],
    [1, 99, "acdeb"],
  ])("del %i al %i", (from, to, want) => {
    const d = draft();
    expect(ids(run(d, stepsTo(keysOf(d), keysOf(d)[from], to)))).toBe(want);
    expect(moved(["a", "b", "c", "d", "e"], "abcde"[from], to).join("")).toBe(want);
  });
  it("uno que ya no está no mueve nada", () => {
    expect(stepsTo(["a", "b"], "x", 0)).toEqual([]);
  });
});

describe("deshacer", () => {
  it("vuelve al orden de antes, con varios movidos", () => {
    const d = draft();
    const before = keysOf(d);
    let after = run(d, stepsTo(before, before[4], 0));
    after = run(after, stepsTo(keysOf(after), before[1], 4));
    expect(ids(after)).toBe("eacdb");
    expect(ids(run(after, stepsBack(keysOf(after), before)))).toBe("abcde");
  });
  it("con uno quitado y uno agregado en el medio, no revive ni pierde nada", () => {
    const d = draft();
    const before = keysOf(d);
    let now = run(d, stepsTo(before, before[4], 0));
    now = workoutReducer(now, { type: "removeExercise", key: before[2] });
    now = workoutReducer(now, { type: "addExercises", exercises: [{ ...d.exercises[0].exercise, id: "z" }] });
    expect(ids(run(now, stepsBack(keysOf(now), before)))).toBe("abdez");
  });
});

it("el lugar es el más cercano y nunca se sale de la lista", () => {
  expect([-40, 0, 30, 32, 900].map((y) => slotAt(y, 62, 5))).toEqual([0, 0, 0, 1, 4]);
});

it("la lista corre sola cerca de los bordes, y no más que el tope", () => {
  expect(edgeSpeed(300, 0, 600)).toBe(0);
  expect(edgeSpeed(28, 0, 600)).toBe(-6);
  expect(edgeSpeed(590, 0, 600)).toBeGreaterThan(8);
  expect(edgeSpeed(-500, 0, 600)).toBe(-12);
  expect(edgeSpeed(2000, 0, 600)).toBe(12);
});

describe("la fila aparece bajo el dedo", () => {
  it("con lugar, baja la lista", () => expect(placeUnder(400, 1, 60, 5, 700)).toEqual({ pad: 310, scroll: 0 }));
  it("sin lugar para tanto, la lista queda entera a la vista", () => expect(placeUnder(690, 0, 60, 5, 700)).toEqual({ pad: 400, scroll: 0 }));
  it("si no entra, se corre", () => expect(placeUnder(100, 9, 60, 20, 700)).toEqual({ pad: 0, scroll: 470 }));
  it("nunca se corre más de lo que hay", () => expect(placeUnder(10, 4, 60, 5, 700)).toEqual({ pad: 0, scroll: 0 }));
});
