import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { requestFinish, setLivePaused, takeFinishRequest } from "./live-controls";
import { readRestTimer, restTimerKey, writeRestTimer } from "./rest-alerts";
import { newDraft, type WorkoutDraft } from "./state";
import { draftKey, readDraft, writeDraft } from "./useDraftPersistence";

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const key = draftKey("live", "r1");
const live = (): WorkoutDraft =>
  ({
    ...newDraft("live", { localDate: "2026-12-29", localTime: "10:00", nowMs: NOW - 20 * MIN }),
    routineName: "Empuje",
    exercises: [{ key: "e", exercise: { id: "x", name: "Banca" }, notes: "", baseNotes: null, routineExerciseId: null, restSeconds: 90, sets: [] }],
  }) as unknown as WorkoutDraft;

// Los unitarios corren en Node: un teléfono mínimo.
const fakeStore = () => {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
let events = 0;
beforeEach(() => {
  events = 0;
  (globalThis as { window?: unknown }).window = { localStorage: fakeStore(), sessionStorage: fakeStore(), dispatchEvent: () => (events++, true) };
});
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("pausar y reanudar desde el aviso", () => {
  it("una lista en blanco de ayer, sin nada tildado: arranca ahora y queda en pausa", () => {
    const blank = draftKey("live", "blank");
    writeDraft(blank, { ...live(), startedAtMs: NOW - 20 * 60 * MIN }, "ana");
    expect(setLivePaused("blank", true, "ana", NOW)).toBe(true);
    expect(readDraft(blank, "ana")?.draft).toMatchObject({ startedAtMs: NOW, pauses: [{ atMs: NOW, resumedAtMs: null }] });
  });

  it("pausa lo guardado, frena el descanso y avisa a esta pestaña", () => {
    writeDraft(key, live(), "ana");
    writeRestTimer(restTimerKey(key), { id: 1, startMs: NOW - 45_000, totalS: 90 });
    expect(setLivePaused("r1", true, "ana", NOW)).toBe(true);
    expect(readDraft(key, "ana")?.draft.pauses).toEqual([{ atMs: NOW, resumedAtMs: null }]);
    expect(readRestTimer(restTimerKey(key), NOW + 10 * MIN)).toMatchObject({ frozenLeftS: 45 });
    expect(events).toBe(1);
    // Ya estaba en pausa: no cambia nada.
    expect(setLivePaused("r1", true, "ana", NOW + MIN)).toBe(false);
    expect(events).toBe(1);
  });

  it("reanuda: cierra la pausa y el descanso sigue con lo que quedaba", () => {
    writeDraft(key, live(), "ana");
    writeRestTimer(restTimerKey(key), { id: 1, startMs: NOW - 45_000, totalS: 90 });
    setLivePaused("r1", true, "ana", NOW);
    expect(setLivePaused("r1", false, "ana", NOW + 6 * MIN)).toBe(true);
    expect(readDraft(key, "ana")?.draft.pauses).toEqual([{ atMs: NOW, resumedAtMs: NOW + 6 * MIN }]);
    expect(readRestTimer(restTimerKey(key), NOW + 6 * MIN)).toEqual({ id: 1, startMs: NOW + 6 * MIN - 45_000, totalS: 90 });
  });

  it("sin entrenamiento guardado, o de otra persona, no hace nada", () => {
    expect(setLivePaused("r1", true, "ana", NOW)).toBe(false);
    writeDraft(key, live(), "ana");
    expect(setLivePaused("r1", true, null, NOW)).toBe(false);
    expect(readDraft(key, "ana")?.draft.pauses).toEqual([]);
  });
});

describe("terminar desde el aviso", () => {
  it("el pedido vale una vez, para ese entrenamiento y por un momento", () => {
    requestFinish("r1", NOW);
    expect(takeFinishRequest("r2", NOW + 1_000)).toBe(false); // lo consume igual: era para otro
    requestFinish("r1", NOW);
    expect(takeFinishRequest("r1", NOW + 1_000)).toBe(true);
    expect(takeFinishRequest("r1", NOW + 2_000)).toBe(false);
    requestFinish("r1", NOW);
    expect(takeFinishRequest("r1", NOW + 60_000)).toBe(false);
  });
});
