import { expect, it } from "vitest";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { newDraft, workoutReducer } from "./state";

const routine = (id: string, name: string): RoutineForEditor => ({
  id, name, notes: null,
  exercises: [{
    id: `${id}-e`, restSeconds: 60, notes: null,
    exercise: { id: `${id}-x`, name: `Ejercicio ${name}`, nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, mediaUrl: null, primaryGroupKey: "chest" },
    sets: [{ id: `${id}-s`, kind: "normal", targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, restSeconds: null }],
  }],
});

it("cargar otra rutina suma sus ejercicios y conserva los que ya estaban, con la primera rutina", () => {
  let d = newDraft("log", { localDate: "2026-12-28", localTime: "10:00" });
  d = workoutReducer(d, { type: "appendRoutine", routine: routine("a", "Empuje") });
  expect(d).toMatchObject({ routineId: "a", routineName: "Empuje" });
  d = workoutReducer(d, { type: "appendRoutine", routine: routine("b", "Piernas") });
  expect(d.routineId).toBe("a");
  expect(d.exercises.map((e) => e.exercise.name)).toEqual(["Ejercicio Empuje", "Ejercicio Piernas"]);
  expect(d.exercises.every((e) => e.sets[0].completed)).toBe(true);
});
