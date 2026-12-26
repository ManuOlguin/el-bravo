import { expect, it } from "vitest";
import type { WorkoutDraft } from "./state";
import { normalizeDraft } from "./useDraftPersistence";

it("un borrador guardado por la versión anterior (sin bajadas) se puede retomar", () => {
  const old = { exercises: [{ key: "e", sets: [{ key: "s", kind: "drop", reps: 8 }] }] } as unknown as WorkoutDraft;
  expect(normalizeDraft(old).exercises[0].sets[0].drops).toEqual([]);
});
