import { describe, expect, it } from "vitest";
import { finishedInput } from "./finish-live";
import { newDraft, workoutReducer, type WorkoutDraft } from "./state";
import { normalizeDraft } from "./useDraftPersistence";

const MIN = 60_000;
const START = Date.UTC(2026, 11, 29, 13, 0);
const TZ = "America/Argentina/Buenos_Aires";
const at = (min: number) => START + min * MIN;

const set = (key: string, completed: boolean) => ({
  key, kind: "normal" as const, reps: 10, durationSeconds: null, weightKg: 50, drops: [], restSeconds: null,
  completed, completedAt: completed ? at(5) : null, routineSetId: null,
});
const live = (): WorkoutDraft =>
  ({
    ...newDraft("live", { localDate: "2026-12-29", localTime: "10:00", nowMs: START }),
    exercises: [{ key: "e", exercise: { id: "x", name: "Banca", measureType: "reps", tracksWeight: true }, notes: "", baseNotes: null, routineExerciseId: null, restSeconds: 90, sets: [set("a", true), set("b", false)] }],
  }) as unknown as WorkoutDraft;
const finish = (d: WorkoutDraft, endMin: number, minutes?: number) => finishedInput(d, { categoryId: "cat", endMs: at(endMin), tz: TZ, minutes }).durationMinutes;

describe("pausar y reanudar en el borrador", () => {
  it("pausa, no pausa dos veces, reanuda", () => {
    const paused = workoutReducer(live(), { type: "pause", nowMs: at(20) });
    expect(paused.pauses).toEqual([{ atMs: at(20), resumedAtMs: null }]);
    expect(workoutReducer(paused, { type: "pause", nowMs: at(22) })).toBe(paused);
    const resumed = workoutReducer(paused, { type: "resume", nowMs: at(35) });
    expect(resumed.pauses).toEqual([{ atMs: at(20), resumedAtMs: at(35) }]);
    expect(workoutReducer(resumed, { type: "resume", nowMs: at(40) })).toBe(resumed);
  });

  it("registrar algo ya hecho no se pausa", () => {
    const log = newDraft("log", { localDate: "2026-12-29", localTime: "10:00" });
    expect(workoutReducer(log, { type: "pause", nowMs: at(1) })).toBe(log);
  });

  it("tildar una serie en pausa reanuda en ese momento; destildar no", () => {
    const paused = workoutReducer(live(), { type: "pause", nowMs: at(20) });
    const unticked = workoutReducer(paused, { type: "toggleSetDone", exerciseKey: "e", setKey: "a", nowMs: at(25) });
    expect(unticked.pauses).toEqual([{ atMs: at(20), resumedAtMs: null }]);
    const ticked = workoutReducer(paused, { type: "toggleSetDone", exerciseKey: "e", setKey: "b", nowMs: at(26) });
    expect(ticked.pauses).toEqual([{ atMs: at(20), resumedAtMs: at(26) }]);
  });

  it("lo de otra pestaña se une; si no trae nada nuevo, el borrador es el mismo", () => {
    const paused = workoutReducer(live(), { type: "pause", nowMs: at(20) });
    expect(workoutReducer(paused, { type: "syncPauses", pauses: [{ atMs: at(20), resumedAtMs: null }] })).toBe(paused);
    expect(workoutReducer(paused, { type: "syncPauses", pauses: [{ atMs: at(20), resumedAtMs: at(31) }] }).pauses).toEqual([{ atMs: at(20), resumedAtMs: at(31) }]);
  });
});

describe("la duración que se guarda", () => {
  const withPause = (from: number, to: number | null): WorkoutDraft => ({ ...live(), pauses: [{ atMs: at(from), resumedAtMs: to === null ? null : at(to) }] });

  it("sin pausas, como siempre", () => expect(finish(live(), 45)).toBe(45));
  it("63 minutos con 15 en pausa: 48", () => expect(finish(withPause(20, 35), 63)).toBe(48));
  it("la pausa abierta se cierra en el fin elegido", () => expect(finish(withPause(40, null), 63)).toBe(40));
  it("si el fin elegido es anterior a la pausa, la pausa no descuenta", () => expect(finish(withPause(40, null), 30)).toBe(30));
  it("la duración cargada a mano vale tal cual", () => expect(finish(withPause(20, 35), 63, 55)).toBe(55));
  it("a mano puede pasar el tiempo de reloj (arrancó la app tarde), y nunca baja de 1", () => {
    expect(finish(withPause(20, 35), 63, 90)).toBe(90);
    expect(finish(withPause(20, 35), 63, 0)).toBe(1);
  });
  it("con el reloj del teléfono atrasado respecto del inicio: 1 minuto", () => {
    expect(finish(withPause(20, 35), -10)).toBe(1);
    expect(finish(live(), -10, 45)).toBe(45);
  });
  it("todo en pausa: mínimo 1 minuto", () => expect(finish(withPause(0, null), 63)).toBe(1));
});

describe("borradores guardados antes de que existieran las pausas", () => {
  it("un entrenamiento en vivo sin el campo queda sin pausas", () => {
    const old = live();
    delete (old as { pauses?: unknown }).pauses;
    expect(normalizeDraft(old).pauses).toEqual([]);
  });
  it("un campo roto no rompe el entrenamiento", () => {
    expect(normalizeDraft({ ...live(), pauses: "x" as unknown as [] }).pauses).toEqual([]);
  });
});
