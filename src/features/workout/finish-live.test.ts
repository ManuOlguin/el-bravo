import { expect, it } from "vitest";
import { finishedInput } from "./finish-live";
import { newDraft, type WorkoutDraft } from "./state";

const START = Date.UTC(2026, 11, 28, 13, 0);

it("manda solo lo hecho y deja el borrador entero, con el mismo clientRequestId", () => {
  const base = newDraft("live", { localDate: "2026-12-28", localTime: "10:00", nowMs: START });
  const set = (key: string, completed: boolean) => ({
    key, kind: "normal" as const, reps: 10, durationSeconds: null, weightKg: 50, drops: [], restSeconds: null,
    completed, completedAt: completed ? START : null, routineSetId: null,
  });
  const draft = {
    ...base,
    exercises: [{ key: "e", exercise: { id: "x", name: "Banca", measureType: "reps", tracksWeight: true }, notes: "", baseNotes: null, routineExerciseId: null, restSeconds: 90, sets: [set("a", true), set("b", false)] }],
  } as unknown as WorkoutDraft;
  const before = structuredClone(draft);

  const input = finishedInput(draft, { categoryId: "cat", endMs: START + 45 * 60_000, tz: "America/Argentina/Buenos_Aires" });

  expect(input.exercises[0].sets).toHaveLength(1);
  expect(input).toMatchObject({ clientRequestId: base.clientRequestId, durationMinutes: 45, activityCategoryId: "cat" });
  expect(draft).toEqual(before);
});
