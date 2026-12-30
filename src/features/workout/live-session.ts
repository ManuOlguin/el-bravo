/**
 * Estado de un entrenamiento en vivo en el tiempo: cuánto lleva, cuándo fue la última serie tildada y si
 * parece olvidado (como pasaba en Strong: lo dejabas abierto y aparecía uno de 7 horas). Funciones puras.
 */
import { activeMs, openPause, pausedMs, pausesOf, type Pause } from "./pause";
import type { WorkoutDraft } from "./state";

/** Sin tildar series durante más de 1 h: probablemente terminó y se olvidó de cerrarlo. */
export const IDLE_LIMIT_MS = 60 * 60_000;
/** Más de 3 h en total: se pide confirmar la duración antes de guardar. */
export const LONG_LIMIT_MS = 3 * 60 * 60_000;
/** Lo que se suma después de la última serie al sugerir la hora de fin (estirar, cambiarse). */
export const COOLDOWN_MS = 5 * 60_000;

export type LiveStatus = {
  startedAtMs: number;
  /** Cuándo se miró. */
  nowMs: number;
  /** Última serie tildada (null si todavía no tildó ninguna). */
  lastSetAtMs: number | null;
  /** Tiempo entrenado: desde el inicio, sin las pausas. Es lo que muestra el reloj y lo que se guarda. */
  elapsedMs: number;
  /** Todo lo que estuvo en pausa hasta ahora, con la pausa abierta. */
  pausedMs: number;
  /** Desde cuándo está en pausa; `null` si no lo está. */
  pausedSinceMs: number | null;
  pauses: Pause[];
  /** Desde la última serie tildada o, si no hay, desde que empezó. Es tiempo de reloj: la pausa no lo frena. */
  idleMs: number;
  /** Lleva más de `IDLE_LIMIT_MS` sin actividad, esté o no en pausa. */
  stale: boolean;
  /** Entrenó más de `LONG_LIMIT_MS`. */
  long: boolean;
  /** Hora de fin sugerida: la última serie + `COOLDOWN_MS` (nunca después de ahora). Sin series: ahora. */
  suggestedEndMs: number;
};

export function lastSetAt(draft: WorkoutDraft): number | null {
  let last: number | null = null;
  for (const e of draft.exercises) for (const s of e.sets) if (s.completed && s.completedAt !== null && (last === null || s.completedAt > last)) last = s.completedAt;
  return last;
}

export function liveStatus(draft: WorkoutDraft, nowMs: number): LiveStatus {
  const startedAtMs = draft.startedAtMs ?? nowMs;
  const pauses = pausesOf(draft);
  const lastSetAtMs = lastSetAt(draft);
  const elapsedMs = activeMs(startedAtMs, pauses, nowMs);
  const idleMs = Math.max(0, nowMs - (lastSetAtMs ?? startedAtMs));
  return {
    startedAtMs,
    nowMs,
    lastSetAtMs,
    elapsedMs,
    pausedMs: pausedMs(pauses, startedAtMs, nowMs),
    pausedSinceMs: openPause(pauses)?.atMs ?? null,
    pauses,
    idleMs,
    stale: idleMs > IDLE_LIMIT_MS,
    long: elapsedMs > LONG_LIMIT_MS,
    suggestedEndMs: lastSetAtMs === null ? nowMs : Math.min(nowMs, lastSetAtMs + COOLDOWN_MS),
  };
}

type Timed = Pick<LiveStatus, "startedAtMs" | "pauses">;

/** Minutos entrenados hasta `endMs`: sin las pausas anteriores, y la que sigue abierta se corta ahí. Mínimo 1. */
export const minutesUntil = (s: Timed, endMs: number): number => Math.max(1, Math.round(activeMs(s.startedAtMs, s.pauses, endMs) / 60_000));

/** Minutos en pausa hasta `endMs`. */
export const pausedMinutesUntil = (s: Timed, endMs: number): number => Math.round(pausedMs(s.pauses, s.startedAtMs, endMs) / 60_000);

/** Hay que confirmar la hora de fin antes de guardar. */
export const needsEndConfirmation = (s: LiveStatus) => s.stale || s.long;

export type EndChoice = { kind: "suggested" } | { kind: "now" } | { kind: "custom"; minutes: number };

/** Hora de fin según la elección (la duración a mano se cuenta desde el inicio, mínimo 1 min). */
export function endMsFor(choice: EndChoice, status: LiveStatus, nowMs: number): number {
  if (choice.kind === "suggested") return status.suggestedEndMs;
  if (choice.kind === "now") return nowMs;
  return Math.min(nowMs, status.startedAtMs + Math.max(1, Math.round(choice.minutes)) * 60_000);
}

/** El tope de "Otra duración", en uno olvidado o muy largo: el tiempo de reloj desde que empezó, con las pausas. */
export const maxMinutes = (s: Pick<LiveStatus, "startedAtMs" | "nowMs">): number => Math.max(1, Math.round((s.nowMs - s.startedAtMs) / 60_000));

/** Los minutos que se guardan según la elección. La duración cargada a mano es lo que la persona dice que entrenó, sin pasar el reloj. */
export function durationFor(choice: EndChoice, status: LiveStatus): number {
  if (choice.kind === "custom") return Math.min(maxMinutes(status), Math.max(1, Math.round(choice.minutes)));
  return minutesUntil(status, endMsFor(choice, status, status.nowMs));
}

/**
 * Al volver a la pantalla: ofrecer retomar si tildó algo, o si lo empezó hace poco (aunque no haya tildado).
 * En blanco, también si tiene algún ejercicio: sin rutina, la lista no está en ningún otro lado.
 */
export function isResumable(draft: WorkoutDraft, nowMs: number, setsDone: number): boolean {
  if (draft.mode !== "live" || draft.startedAtMs === null) return false;
  return setsDone > 0 || (draft.routineId === null && draft.exercises.length > 0) || nowMs - draft.startedAtMs < IDLE_LIMIT_MS;
}

/**
 * Una lista en blanco sin nada tildado no es tiempo entrenando: pasada la hora se conserva la lista y el reloj empieza en
 * `nowMs`, sin pausas. Cualquier otro borrador vuelve igual (el mismo objeto).
 */
export function freshStart(draft: WorkoutDraft, nowMs: number): WorkoutDraft {
  if (draft.mode !== "live" || draft.routineId !== null || draft.startedAtMs === null) return draft;
  if (nowMs - draft.startedAtMs <= IDLE_LIMIT_MS || draft.exercises.some((e) => e.sets.some((s) => s.completed))) return draft;
  return { ...draft, startedAtMs: nowMs, pauses: [] };
}
