/**
 * Lo que se ve del entrenamiento en curso fuera de su pantalla: el aviso y el botón del medio leen lo mismo.
 * Funciones puras sobre lo guardado en el teléfono.
 */
import { formatDuration } from "@/src/lib/time";
import { liveHref } from "./live-draft";
import { freshStart, isResumable, liveStatus } from "./live-session";
import { formatClock, restLeft, type RestTimerState } from "./rest-timer";
import { draftSummary, type WorkoutDraft } from "./state";

/** Si se cumplen dos, gana el de más a la derecha. */
export type LiveState = "work" | "rest" | "paused" | "stale";
/** Como lo devuelve `liveDrafts`: `routineId` es el final de la clave (el id de la rutina o `BLANK_LIVE_ID`). */
export type LiveFound = { routineId: string; draft: WorkoutDraft; savedAt: number };

export type LiveView = {
  id: string;
  href: string;
  /** `null`: en blanco. */
  name: string | null;
  setsDone: number;
  setsTotal: number;
  state: LiveState;
  /** Hay una pausa abierta (también puede estar `stale`). */
  paused: boolean;
  /** Segundos entrenados, sin las pausas. */
  elapsedS: number;
  pausedForS: number | null;
  /** Minutos desde la última serie. */
  idleMin: number;
  rest: { leftS: number; totalS: number } | null;
};

/** El entrenamiento en vivo más reciente que vale la pena retomar. */
export function pickLive(found: LiveFound[], nowMs: number): LiveFound | null {
  let best: LiveFound | null = null;
  for (const f of found) {
    // Sin ejercicios no hay nada en curso (un entrenamiento en blanco al que solo se le eligió la actividad).
    if (f.draft.exercises.length === 0) continue;
    if (!isResumable(f.draft, nowMs, draftSummary(f.draft).setsDone)) continue;
    if (!best || f.savedAt > best.savedAt) best = f;
  }
  return best;
}

export function liveView(found: LiveFound, rest: RestTimerState | null, nowMs: number): LiveView {
  // Con la misma regla que al abrirlo: una lista en blanco sin empezar no lleva horas.
  const st = liveStatus(freshStart(found.draft, nowMs), nowMs);
  const { setsDone, setsTotal } = draftSummary(found.draft);
  const paused = st.pausedSinceMs !== null;
  const leftS = rest ? restLeft(rest, nowMs) : 0;
  const resting = rest !== null && leftS > 0;
  return {
    id: found.routineId,
    href: liveHref(found.routineId),
    name: found.draft.routineName || null,
    setsDone,
    setsTotal,
    state: st.stale ? "stale" : paused ? "paused" : resting ? "rest" : "work",
    paused,
    elapsedS: Math.floor(st.elapsedMs / 1000),
    pausedForS: st.pausedSinceMs === null ? null : Math.max(0, Math.floor((nowMs - st.pausedSinceMs) / 1000)),
    idleMin: Math.round(st.idleMs / 60_000),
    rest: resting && rest ? { leftS, totalS: rest.totalS } : null,
  };
}

const setsText = (v: LiveView) => `${v.setsDone} de ${v.setsTotal === 1 ? "1 serie" : `${v.setsTotal} series`}`;
const agoText = (seconds: number) => (seconds < 60 ? "recién" : `hace ${formatDuration(Math.floor(seconds / 60))}`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** El aviso. `withTime`: solo donde no hay barra, porque ahí no está el botón del medio para decir el tiempo. */
export function bannerText(v: LiveView, withTime: boolean): { title: string; line: string } {
  const clock = formatClock(v.elapsedS);
  if (v.state === "stale") return { title: v.name ? `¿Terminaste ${v.name}?` : "¿Terminaste de entrenar?", line: `Sin series hace ${formatDuration(v.idleMin)}` };
  if (v.state === "paused") {
    const ago = agoText(v.pausedForS ?? 0);
    return { title: v.name ? `${v.name} en pausa` : "Entrenamiento en pausa", line: withTime ? `${clock} · frenado ${ago}` : `${capital(ago)} · no cuenta` };
  }
  const title = v.name ? `Entrenando · ${v.name}` : "Entrenando";
  if (v.state === "rest" && v.rest) return { title, line: withTime ? `${clock} · descanso ${formatClock(v.rest.leftS)}` : `Descansando · ${setsText(v)}` };
  return { title, line: withTime ? `${clock} · ${setsText(v)}` : setsText(v) };
}

/** El botón del medio: el número, la palabra de abajo, cómo se llama para un lector de pantalla y cuánto queda del descanso (de 0 a 1). */
export function centerText(v: LiveView): { time: string; label: string; name: string; progress: number | null } {
  const clock = formatClock(v.elapsedS);
  const of = v.name ? ` ${v.name}` : "";
  if (v.state === "stale") return { time: clock, label: "¿Seguís?", name: v.name ? `¿Seguís con ${v.name}? Abrir` : "¿Seguís entrenando? Abrir", progress: null };
  if (v.state === "paused") return { time: clock, label: "En pausa", name: v.name ? `${v.name} en pausa. Abrir` : "Entrenamiento en pausa. Abrir", progress: null };
  if (v.state === "rest" && v.rest) {
    return { time: formatClock(v.rest.leftS), label: "Descanso", name: `Seguir entrenando${of}, en descanso`, progress: v.rest.totalS > 0 ? v.rest.leftS / v.rest.totalS : 0 };
  }
  return { time: clock, label: "Seguir", name: `Seguir entrenando${of}`, progress: null };
}
