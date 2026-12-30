import { describe, expect, it } from "vitest";
import { COOLDOWN_MS, durationFor, freshStart, endMsFor, isResumable, lastSetAt, liveStatus, minutesUntil, needsEndConfirmation, pausedMinutesUntil } from "./live-session";
import { newDraft, type SetDraft, type WorkoutDraft } from "./state";

const MIN = 60_000;
const START = Date.UTC(2026, 9, 31, 21, 0); // 18:00 en Buenos Aires

const set = (completedAt: number | null): SetDraft => ({
  key: `s${completedAt}`,
  kind: "normal",
  reps: 10,
  durationSeconds: null,
  weightKg: 50,
  drops: [],
  restSeconds: null,
  completed: completedAt !== null,
  completedAt,
  routineSetId: null,
});

function live(setsAt: (number | null)[]): WorkoutDraft {
  const d = newDraft("live", { localDate: "2026-10-31", localTime: "18:00", nowMs: START });
  return {
    ...d,
    exercises: [{ key: "e", exercise: { id: "x", name: "Banca" } as WorkoutDraft["exercises"][number]["exercise"], notes: "", baseNotes: null, routineExerciseId: null, restSeconds: null, sets: setsAt.map(set) }],
  };
}

describe("liveStatus", () => {
  it("entrenamiento normal: ni olvidado ni largo", () => {
    const d = live([START + 10 * MIN, START + 40 * MIN, null]);
    const s = liveStatus(d, START + 50 * MIN);
    expect(lastSetAt(d)).toBe(START + 40 * MIN);
    expect(s).toMatchObject({ elapsedMs: 50 * MIN, idleMs: 10 * MIN, stale: false, long: false });
    expect(needsEndConfirmation(s)).toBe(false);
  });

  it("olvidado: más de 1 h sin tildar; sugiere la última serie + 5 min", () => {
    const d = live([START + 10 * MIN, START + 55 * MIN]);
    const s = liveStatus(d, START + 5 * 60 * MIN);
    expect(s.stale).toBe(true);
    expect(s.suggestedEndMs).toBe(START + 55 * MIN + COOLDOWN_MS);
    expect(needsEndConfirmation(s)).toBe(true);
  });

  it("largo pero activo (3 h 10 min tildando): pide confirmar igual", () => {
    const d = live([START + 180 * MIN, START + 188 * MIN]);
    const s = liveStatus(d, START + 190 * MIN);
    expect([s.stale, s.long]).toEqual([false, true]);
    expect(needsEndConfirmation(s)).toBe(true);
  });

  it("sin series tildadas: la inactividad se cuenta desde el inicio y la sugerencia es ahora", () => {
    const s = liveStatus(live([null, null]), START + 70 * MIN);
    expect(s).toMatchObject({ lastSetAtMs: null, idleMs: 70 * MIN, stale: true, suggestedEndMs: START + 70 * MIN });
  });

  it("la sugerencia nunca queda en el futuro", () => {
    const now = START + 42 * MIN;
    expect(liveStatus(live([START + 40 * MIN]), now).suggestedEndMs).toBe(now);
  });
});

describe("endMsFor", () => {
  const d = live([START + 30 * MIN]);
  const now = START + 4 * 60 * MIN;
  const s = liveStatus(d, now);

  it("sugerida, ahora o a mano (desde el inicio, mínimo 1 min, nunca después de ahora)", () => {
    expect(endMsFor({ kind: "suggested" }, s, now)).toBe(START + 35 * MIN);
    expect(endMsFor({ kind: "now" }, s, now)).toBe(now);
    expect(endMsFor({ kind: "custom", minutes: 75 }, s, now)).toBe(START + 75 * MIN);
    expect(endMsFor({ kind: "custom", minutes: 0 }, s, now)).toBe(START + MIN);
    expect(endMsFor({ kind: "custom", minutes: 999 }, s, now)).toBe(now);
  });
});

describe("isResumable", () => {
  const ofRoutine = (setsAt: (number | null)[]) => ({ ...live(setsAt), routineId: "r1" });
  it("con rutina: con series tildadas siempre; sin tildar solo si lo empezó hace menos de 1 h", () => {
    expect(isResumable(ofRoutine([START + MIN]), START + 10 * 60 * MIN, 1)).toBe(true);
    expect(isResumable(ofRoutine([null]), START + 20 * MIN, 0)).toBe(true);
    expect(isResumable(ofRoutine([null]), START + 90 * MIN, 0)).toBe(false);
    expect(isResumable({ ...live([]), mode: "log" }, START, 0)).toBe(false);
  });
  it("en blanco: con un ejercicio siempre, porque la lista no está en ningún otro lado", () => {
    expect(isResumable(live([null]), START + 90 * MIN, 0)).toBe(true);
    expect(isResumable({ ...live([]), exercises: [] }, START + 90 * MIN, 0)).toBe(false);
  });
});

describe("freshStart", () => {
  const blank = { ...live([null, null]), pauses: [{ atMs: START + MIN, resumedAtMs: null }] };
  it("en blanco, sin nada tildado y pasada la hora: queda la lista y el reloj empieza ahora, sin pausas", () => {
    const now = START + 20 * 60 * MIN;
    expect(freshStart(blank, now)).toEqual({ ...blank, startedAtMs: now, pauses: [] });
  });
  it("no toca uno de hace menos de una hora, con algo tildado, de una rutina o que no es en vivo", () => {
    const now = START + 90 * MIN;
    expect(freshStart(blank, START + 60 * MIN)).toBe(blank);
    for (const d of [live([START + MIN, null]), { ...blank, routineId: "r1" }, { ...blank, mode: "log" as const }]) expect(freshStart(d, now)).toBe(d);
  });
});

describe("con pausas", () => {
  const paused = (d: WorkoutDraft, pauses: [number, number | null][]): WorkoutDraft => ({
    ...d,
    pauses: pauses.map(([a, b]) => ({ atMs: START + a * MIN, resumedAtMs: b === null ? null : START + b * MIN })),
  });

  it("el reloj no cuenta la pausa", () => {
    const s = liveStatus(paused(live([START + 10 * MIN, START + 60 * MIN]), [[20, 35]]), START + 63 * MIN);
    expect(s).toMatchObject({ nowMs: START + 63 * MIN, elapsedMs: 48 * MIN, pausedMs: 15 * MIN, pausedSinceMs: null, stale: false });
  });

  it("en pausa: dice desde cuándo y el reloj queda quieto", () => {
    const d = paused(live([START + 10 * MIN, START + 38 * MIN]), [[40, null]]);
    expect(liveStatus(d, START + 50 * MIN)).toMatchObject({ elapsedMs: 40 * MIN, pausedSinceMs: START + 40 * MIN });
    expect(liveStatus(d, START + 55 * MIN).elapsedMs).toBe(40 * MIN);
  });

  it("en pausa durante horas: sigue valiendo la hora sin series, y el fin sugerido descuenta solo las pausas anteriores", () => {
    const d = paused(live([START + 10 * MIN, START + 30 * MIN]), [[15, 20], [32, null]]);
    const s = liveStatus(d, START + 5 * 60 * MIN);
    expect(s.stale).toBe(true);
    expect(s.suggestedEndMs).toBe(START + 30 * MIN + COOLDOWN_MS);
    // 35 minutos de reloj, menos 5 de la primera pausa y 3 de la abierta, que se corta en el fin elegido.
    expect(minutesUntil(s, s.suggestedEndMs)).toBe(27);
    expect(pausedMinutesUntil(s, s.suggestedEndMs)).toBe(8);
    expect(durationFor({ kind: "suggested" }, s)).toBe(27);
    // "Recién": todo lo que pasó después de pausar no cuenta.
    expect(durationFor({ kind: "now" }, s)).toBe(27);
    expect(durationFor({ kind: "custom", minutes: 60 }, s)).toBe(60);
    expect(durationFor({ kind: "custom", minutes: 900 }, s)).toBe(300); // "Otra duración" no pasa el reloj, como siempre
  });

  it("largo se mide sobre lo entrenado, no sobre el reloj", () => {
    const d = paused(live([START + 195 * MIN]), [[10, 100]]);
    expect(liveStatus(d, START + 200 * MIN)).toMatchObject({ elapsedMs: 110 * MIN, long: false });
  });
});
