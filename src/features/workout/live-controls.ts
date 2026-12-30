"use client";
/**
 * Lo que se le hace al entrenamiento en curso desde fuera de su pantalla (el aviso): pausar, reanudar y pedir terminar.
 * Lee lo guardado en el teléfono, lo cambia y lo vuelve a escribir. Otra pestaña se entera por el evento `storage`;
 * esta, por `LIVE_EVENT`. Todo con try/catch: sin storage no hay nada que tocar.
 */
import { freshStart } from "./live-session";
import { liveHref } from "./live-draft";
import { armRest, primeRestAudio, readRestTimer, restTimerKey, writeRestTimer } from "./rest-alerts";
import { freezeRest, thawRest } from "./rest-timer";
import { workoutReducer } from "./state";
import { draftKey, readDraft, writeDraft } from "./useDraftPersistence";

export const LIVE_EVENT = "elbravo:live";

/** Lo guardado cambió en esta pestaña: el aviso, el botón del medio y los "Empezar" lo vuelven a leer. */
export function notifyLive(): void {
  try {
    window.dispatchEvent(new Event(LIVE_EVENT));
  } catch {
    // sin eventos, el aviso se actualiza en su próximo segundo
  }
}

/** Pausa o reanuda. Devuelve si cambió algo. */
export function setLivePaused(id: string, paused: boolean, owner: string | null, nowMs: number): boolean {
  const key = draftKey("live", id);
  const stored = readDraft(key, owner);
  if (!stored) return false;
  const draft = workoutReducer(freshStart(stored.draft, nowMs), { type: paused ? "pause" : "resume", nowMs });
  if (draft === stored.draft) return false;
  writeDraft(key, draft, owner);
  const restKey = restTimerKey(key);
  const rest = readRestTimer(restKey, nowMs);
  if (rest) {
    const next = paused ? freezeRest(rest, nowMs) : thawRest(rest, nowMs);
    writeRestTimer(restKey, next);
    if (!paused) primeRestAudio(); // es un toque: el fin del descanso va a poder sonar
    armRest(restKey, next, liveHref(id));
  }
  notifyLive();
  return true;
}

const FINISH_KEY = "elbravo:live-finish";
/** El pedido viaja con la navegación: si en ese rato no se llegó a la pantalla, ya no vale. */
const FINISH_TTL_MS = 30_000;

/** "Terminar" del aviso: la pantalla del entrenamiento va a abrir con la hoja de terminar. No guarda ni descarta nada. */
export function requestFinish(id: string, nowMs: number): void {
  try {
    window.sessionStorage.setItem(FINISH_KEY, JSON.stringify({ id, atMs: nowMs }));
  } catch {
    // sin storage se abre el entrenamiento y "Terminar" está ahí
  }
}

/** Si se pidió terminar este entrenamiento hace un momento. Vale una sola vez. */
export function takeFinishRequest(id: string, nowMs: number): boolean {
  try {
    const raw = window.sessionStorage.getItem(FINISH_KEY);
    if (!raw) return false;
    window.sessionStorage.removeItem(FINISH_KEY);
    const asked = JSON.parse(raw) as { id?: unknown; atMs?: unknown };
    return asked.id === id && typeof asked.atMs === "number" && nowMs - asked.atMs < FINISH_TTL_MS;
  } catch {
    return false;
  }
}
