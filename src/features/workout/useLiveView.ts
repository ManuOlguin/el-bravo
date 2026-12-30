"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useDraftOwner } from "./draft-owner";
import { LIVE_EVENT } from "./live-controls";
import { liveView, pickLive, type LiveView } from "./live-view";
import { readRestTimer, restTimerKey } from "./rest-alerts";
import { draftKey, liveDrafts } from "./useDraftPersistence";

const EVENTS = ["storage", "focus", "pageshow", LIVE_EVENT] as const;

let owner: string | null = null;
/** Serializado: dos lecturas iguales son el mismo valor y React no vuelve a dibujar. */
let snapshot: string | null = null;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function read(): string | null {
  const now = Date.now();
  const found = pickLive(liveDrafts(owner), now);
  return found ? JSON.stringify(liveView(found, readRestTimer(restTimerKey(draftKey("live", found.routineId)), now), now)) : null;
}

function refresh() {
  const next = read();
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!stop) {
    refresh();
    const id = setInterval(refresh, 1000);
    for (const e of EVENTS) window.addEventListener(e, refresh);
    stop = () => {
      clearInterval(id);
      for (const e of EVENTS) window.removeEventListener(e, refresh);
    };
  }
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      stop?.();
      stop = null;
      snapshot = null; // lo próximo que mire empieza de cero: puede ser otra persona
    }
  };
}

/** El entrenamiento en curso en este teléfono, al segundo. En el servidor y antes de leer, `null`. */
export function useLiveView(): LiveView | null {
  const who = useDraftOwner();
  useEffect(() => {
    owner = who;
    refresh();
  }, [who]);
  const raw = useSyncExternalStore(subscribe, () => snapshot, () => null);
  return useMemo(() => (raw ? (JSON.parse(raw) as LiveView) : null), [raw]);
}
