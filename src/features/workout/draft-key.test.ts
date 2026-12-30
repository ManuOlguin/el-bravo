import { expect, it } from "vitest";
import { draftKey, logDraftId } from "./useDraftPersistence";

it("registrar desde una rutina tiene su propio borrador y no pisa el de siempre", () => {
  expect(draftKey("log", logDraftId(null))).toBe("workout-draft:log:new");
  expect(draftKey("log", logDraftId("r1"))).toBe("workout-draft:log:new-r1");
});
