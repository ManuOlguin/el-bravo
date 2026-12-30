"use client";
import { useCallback, useEffect, useState } from "react";
import { useDraftOwner } from "./draft-owner";
import { createDraftWriter } from "./draft-writer";
import { isResumable } from "./live-session";
import { cleanPauses } from "./pause";
import { dropRest, REST_PREFIX, restTimerKey } from "./rest-alerts";
import { draftSummary, type WorkoutDraft, type WorkoutMode } from "./state";

/**
 * Borrador del editor en `localStorage` (clave `workout-draft:<mode>:<id>`), para que un entrenamiento
 * sobreviva a recargas o a cerrar la pestaña. Todo con try/catch: en modo privado o con el storage
 * bloqueado la app funciona igual, solo que sin borrador.
 */

const PREFIX = "workout-draft:";
const VERSION = 1;
/** `owner`: quién lo empezó. No está en los que se guardaron antes de anotarlo. */
type Stored = { v: number; savedAt: number; owner?: string; draft: WorkoutDraft };

export function draftKey(mode: WorkoutMode, id: string) {
  return `${PREFIX}${mode}:${id}`;
}

/** Id del borrador de "registrar": uno general y uno por cada rutina con la que se entra. */
export const logDraftId = (routineId: string | null) => (routineId ? `new-${routineId}` : "new");

function isDraft(d: unknown): d is WorkoutDraft {
  const x = d as Partial<WorkoutDraft> | null;
  return (
    !!x &&
    typeof x.clientRequestId === "string" &&
    (x.mode === "plan" || x.mode === "log" || x.mode === "live") &&
    Array.isArray(x.exercises) &&
    x.exercises.every((e) => !!e && typeof e.key === "string" && !!e.exercise && Array.isArray(e.sets))
  );
}

/** Completa los campos que no existían cuando se guardó el borrador: así actualizar la app no pierde un entrenamiento en curso. */
export function normalizeDraft(d: WorkoutDraft): WorkoutDraft {
  return {
    ...d,
    publicNote: d.publicNote ?? "",
    // Solo el entrenamiento en vivo se pausa. Uno guardado antes de que existieran las pausas no trae el campo.
    ...(d.mode === "live" ? { pauses: cleanPauses(d.pauses) } : {}),
    exercises: d.exercises.map((e) => ({
      ...e,
      baseNotes: e.baseNotes ?? null,
      routineExerciseId: e.routineExerciseId ?? null,
      sets: e.sets.map((s) => ({ ...s, drops: Array.isArray(s.drops) ? s.drops : [], routineSetId: s.routineSetId ?? null })),
    })),
  };
}

/**
 * El borrador guardado, si es de `owner`. Si es de otra persona (su sesión venció y entró alguien más), se borra.
 * Sin saber quién mira (`null`) no se lee, pero tampoco se borra.
 */
export function readDraft(key: string, owner: string | null): { draft: WorkoutDraft; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    if (parsed?.v !== VERSION || !isDraft(parsed.draft)) return null;
    if (parsed.owner && parsed.owner !== owner) {
      if (owner) clearDraft(key);
      return null;
    }
    return { draft: normalizeDraft(parsed.draft), savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function writeDraft(key: string, draft: WorkoutDraft, owner: string | null) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ v: VERSION, savedAt: Date.now(), owner: owner ?? undefined, draft } satisfies Stored));
  } catch {
    // storage lleno o bloqueado: se sigue sin borrador
  }
}

export function clearDraft(key: string) {
  dropRest(restTimerKey(key));
  try {
    window.localStorage.removeItem(key);
    window.localStorage.removeItem(restTimerKey(key)); // el descanso en curso de ese entrenamiento
  } catch {
    // ídem
  }
}

const storedKeys = () => Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)).filter((k) => k !== null);

/** Los entrenamientos en vivo de `owner` guardados en este teléfono. */
export function liveDrafts(owner: string | null): { routineId: string; draft: WorkoutDraft; savedAt: number }[] {
  const prefix = draftKey("live", "");
  try {
    return storedKeys().flatMap((k) => {
      const read = k.startsWith(prefix) ? readDraft(k, owner) : null;
      return read ? [{ routineId: k.slice(prefix.length), ...read }] : [];
    });
  } catch {
    return []; // sin storage: no hay nada en curso
  }
}

/** Hay algo a medias que la app todavía ofrece seguir. Un entrenamiento en vivo viejo y sin series no cuenta. */
export function hasUnsavedDraft(owner: string | null): boolean {
  try {
    return storedKeys().some((k) => {
      const draft = k.startsWith(PREFIX) ? readDraft(k, owner)?.draft : null;
      return !!draft && (draft.mode !== "live" || isResumable(draft, Date.now(), draftSummary(draft).setsDone));
    });
  } catch {
    return false;
  }
}

/** Todos los entrenamientos a medias de este teléfono y sus descansos: al cerrar sesión, el que entra después no los hereda. */
export function clearAllDrafts() {
  dropRest();
  try {
    for (const k of storedKeys()) if (k.startsWith(PREFIX) || k.startsWith(REST_PREFIX)) window.localStorage.removeItem(k);
  } catch {
    // ídem
  }
}

/** Un borrador vale la pena guardarlo si el usuario cargó algo. */
export function isDraftDirty(d: WorkoutDraft) {
  return d.exercises.length > 0 || d.activityCategoryId !== null || d.notes.trim() !== "" || (d.publicNote ?? "").trim() !== "" || d.durationMinutes !== null;
}

/** Lo que escribe una pantalla: el borrador o, en blanco y sin ejercicios, nada, porque ya no hay nada en curso aunque antes hubiera alguno. */
export function saveDraft(key: string, d: WorkoutDraft, owner: string | null) {
  if (isDraftDirty(d)) return writeDraft(key, d, owner);
  if (!owner || d.mode !== "live" || d.routineId !== null) return;
  // Puede haber otro, empezado en otra pestaña: ese no es de esta pantalla.
  const stored = readDraft(key, owner)?.draft;
  if (!stored || stored.clientRequestId === d.clientRequestId) clearDraft(key);
}

/**
 * `saved`: lo que había guardado al montar (`undefined` mientras no se leyó, `null` si no había).
 * Guarda `draft` (con un pequeño debounce) solo mientras `enabled` es true: así una pantalla puede
 * preguntar "¿retomar?" sin pisar el borrador viejo, y dejar de guardar después de enviar.
 */
export function useDraftPersistence(key: string, draft: WorkoutDraft, enabled: boolean) {
  const owner = useDraftOwner();
  const [saved, setSaved] = useState<{ draft: WorkoutDraft; savedAt: number } | null | undefined>(undefined);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage no existe en el servidor: se lee al montar
    setSaved(readDraft(key, owner));
  }, [key, owner]);

  const [writer] = useState(() => createDraftWriter((k, d) => saveDraft(k, d, owner)));

  useEffect(() => {
    if (enabled) writer.schedule(key, draft);
    else writer.cancel();
  }, [key, draft, enabled, writer]);

  // Recargar, cerrar la pestaña o salir a otra pantalla dentro de la pausa perdía lo último que se tildó.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") writer.flush();
    };
    window.addEventListener("pagehide", writer.flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", writer.flush);
      document.removeEventListener("visibilitychange", onVisibility);
      writer.flush();
    };
  }, [writer]);

  const clear = useCallback(() => {
    writer.cancel();
    clearDraft(key);
  }, [key, writer]);
  /** Deja de escribir lo pendiente, sin tocar lo guardado. */
  const cancel = writer.cancel;
  return { saved, clear, cancel };
}
