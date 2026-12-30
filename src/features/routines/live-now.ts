"use client";
import { useMemo, useSyncExternalStore } from "react";
import { LIVE_EVENT } from "@/src/features/workout/live-controls";
import { pickLive } from "@/src/features/workout/live-view";
import { draftSummary, type WorkoutDraft } from "@/src/features/workout/state";
import { useDraftOwner } from "@/src/features/workout/draft-owner";
import { liveDrafts } from "@/src/features/workout/useDraftPersistence";

const EVENTS = ["storage", "focus", "pageshow", LIVE_EVENT] as const;

/** `routineId`: el id de la rutina, o `BLANK_LIVE_ID` si se empezó en blanco. `name`: `null` en blanco. */
export type LiveRoutine = { routineId: string; name: string | null; setsDone: number; setsTotal: number };
type Found = { routineId: string; draft: WorkoutDraft; savedAt: number };

/** El entrenamiento en vivo más reciente que vale la pena retomar. */
export function pickLiveRoutine(found: Found[], nowMs: number): LiveRoutine | null {
  const last = pickLive(found, nowMs);
  if (!last) return null;
  const { setsDone, setsTotal } = draftSummary(last.draft);
  return { routineId: last.routineId, name: last.draft.routineName || null, setsDone, setsTotal };
}

/** Serializado: así dos lecturas iguales son el mismo valor y React no vuelve a dibujar. */
function snapshot(owner: string | null): string | null {
  const live = pickLiveRoutine(liveDrafts(owner), Date.now());
  return live && JSON.stringify(live);
}

function subscribe(onChange: () => void) {
  for (const e of EVENTS) window.addEventListener(e, onChange);
  return () => {
    for (const e of EVENTS) window.removeEventListener(e, onChange);
  };
}

/** La rutina en curso en este teléfono. En el servidor, `null`. */
export function useLiveRoutine(): LiveRoutine | null {
  const owner = useDraftOwner();
  const raw = useSyncExternalStore(subscribe, () => snapshot(owner), () => null);
  return useMemo(() => (raw ? (JSON.parse(raw) as LiveRoutine) : null), [raw]);
}
