import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDraftWriter } from "./draft-writer";
import { newDraft } from "./state";

const draft = (notes: string) => ({ ...newDraft("live", { localDate: "2026-12-28", localTime: "10:00" }), notes });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("junta los cambios seguidos y escribe el último", () => {
  const write = vi.fn();
  const w = createDraftWriter(write);
  w.schedule("k", draft("a"));
  w.schedule("k", draft("b"));
  vi.advanceTimersByTime(250);
  expect(write.mock.calls.map(([k, d]) => [k, d.notes])).toEqual([["k", "b"]]);
});

it("al salir de la pantalla antes de la pausa, escribe igual y una sola vez", () => {
  const write = vi.fn();
  const w = createDraftWriter(write);
  w.schedule("k", draft("serie recién tildada"));
  w.flush();
  vi.advanceTimersByTime(1000);
  expect(write).toHaveBeenCalledTimes(1);
});

it("después de guardar o descartar no vuelve a escribir", () => {
  const write = vi.fn();
  const w = createDraftWriter(write);
  w.schedule("k", draft("x"));
  w.cancel();
  w.flush();
  vi.advanceTimersByTime(1000);
  expect(write).not.toHaveBeenCalled();
});
