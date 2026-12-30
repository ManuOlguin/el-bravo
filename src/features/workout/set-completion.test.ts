import { describe, expect, it } from "vitest";
import { completeSet } from "./set-completion";
import type { ExerciseDraft, SetDraft } from "./state";

const set = (over: Partial<SetDraft> = {}): SetDraft => ({
  key: "s", kind: "normal", reps: null, durationSeconds: null, weightKg: null, drops: [], restSeconds: null,
  completed: false, completedAt: null, routineSetId: null, ...over,
});
const ex = (sets: SetDraft[], over: object = {}) =>
  ({ key: "e", exercise: { id: "x", name: "Banca", measureType: "reps", tracksWeight: true, ...over }, notes: "", baseNotes: null, routineExerciseId: null, restSeconds: 90, sets }) as unknown as ExerciseDraft;
const last = { reps: 8, durationSeconds: null, weightKg: 60 };

describe("completeSet", () => {
  it("con kilos y sin reps toma las reps de la vez pasada y respeta los kilos escritos", () => {
    expect(completeSet(ex([set({ weightKg: 65 })]), 0, last)).toEqual({ ok: true, patch: { reps: 8 } });
  });
  it("con reps y sin kilos toma los kilos", () => {
    expect(completeSet(ex([set({ reps: 6 })]), 0, last)).toEqual({ ok: true, patch: { weightKg: 60 } });
  });
  it("con kilos, sin reps y sin vez pasada: pregunta, aunque arriba haya otra serie", () => {
    expect(completeSet(ex([set({ reps: 10, weightKg: 60 }), set({ weightKg: 65 })]), 1)).toEqual({ ok: false, missing: "reps" });
  });
  it("vacía y sin vez pasada: copia la de arriba; la primera pregunta", () => {
    expect(completeSet(ex([set({ reps: 10, weightKg: 60 }), set()]), 1)).toEqual({ ok: true, patch: { reps: 10, weightKg: 60 } });
    expect(completeSet(ex([set()]), 0)).toEqual({ ok: false, missing: "reps" });
  });
  it("por tiempo pregunta los segundos; sin peso no completa kilos", () => {
    const plank = { measureType: "duration", tracksWeight: false };
    expect(completeSet(ex([set()], plank), 0)).toEqual({ ok: false, missing: "durationSeconds" });
    expect(completeSet(ex([set()], plank), 0, { reps: null, durationSeconds: 45, weightKg: 5 })).toEqual({ ok: true, patch: { durationSeconds: 45 } });
  });
  it("completa entera: nada para completar", () => {
    expect(completeSet(ex([set({ reps: 5, weightKg: 100 })]), 0, last)).toEqual({ ok: true, patch: {} });
  });
  it("drop set con bajadas vacías: toma las de la vez pasada", () => {
    const drops = [{ reps: 6, durationSeconds: null, weightKg: 40 }];
    const blank = [{ reps: null, durationSeconds: null, weightKg: null }];
    expect(completeSet(ex([set({ kind: "drop", reps: 8, weightKg: 60, drops: blank })]), 0, { ...last, drops })).toEqual({ ok: true, patch: { drops } });
  });
});
