import { describe, expect, it } from "vitest";
import { newDraft, type SetDraft, type WorkoutDraft } from "@/src/features/workout/state";
import { pickLiveRoutine } from "./live-now";

const NOW = Date.UTC(2026, 11, 28, 20);
const HOUR = 3_600_000;
const set = (completed: boolean): SetDraft => ({
  key: `s${Math.random()}`, kind: "normal", reps: 10, durationSeconds: null, weightKg: 40, drops: [], restSeconds: null,
  completed, completedAt: completed ? NOW : null, routineSetId: null,
});
const draft = (name: string, done: number, total: number, startedAtMs: number): WorkoutDraft => ({
  ...newDraft("live", { localDate: "2026-12-28", localTime: "17:00" }),
  routineName: name, startedAtMs,
  exercises: [{
    key: "e", notes: "", baseNotes: null, routineExerciseId: null, restSeconds: null,
    exercise: { id: "x", name: "X", nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, primaryGroupKey: "chest", mediaUrl: null },
    sets: Array.from({ length: total }, (_, i) => set(i < done)),
  }],
});

describe("pickLiveRoutine", () => {
  it("sin borradores, null", () => expect(pickLiveRoutine([], NOW)).toBeNull());
  it("la guardada más tarde gana, con sus series", () =>
    expect(pickLiveRoutine([
      { routineId: "a", draft: draft("Piernas", 1, 4, NOW - HOUR), savedAt: 1 },
      { routineId: "b", draft: draft("Empuje", 7, 17, NOW - HOUR), savedAt: 2 },
    ], NOW)).toEqual({ routineId: "b", name: "Empuje", setsDone: 7, setsTotal: 17 }));
  it("en blanco no tiene nombre", () => expect(pickLiveRoutine([{ routineId: "blank", draft: draft("", 1, 2, NOW - HOUR), savedAt: 1 }], NOW)).toMatchObject({ routineId: "blank", name: null }));
  it("una vieja sin ninguna serie tildada no cuenta", () =>
    expect(pickLiveRoutine([{ routineId: "a", draft: { ...draft("Piernas", 0, 4, NOW - 48 * HOUR), routineId: "a" }, savedAt: 1 }], NOW)).toBeNull());
});
