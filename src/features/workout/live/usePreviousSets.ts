"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPendingExerciseId } from "@/src/features/routines-share/match";
import { getLastPerformanceAction } from "@/src/server/actions/activities";
import type { PreviousSetLike } from "../format";

/** Las series de la última vez que se hizo cada ejercicio, por id. Pide cada uno una sola vez. */
export function usePreviousSets(ids: string[], excludeActivityId?: string | null): Record<string, PreviousSetLike[]> {
  const [previous, setPrevious] = useState<Record<string, PreviousSetLike[]>>({});
  const requested = useRef(new Set<string>());
  const idsKey = useMemo(() => [...new Set(ids)].sort().join(","), [ids]);

  useEffect(() => {
    if (!idsKey) return;
    const missing = idsKey.split(",").filter((id) => !requested.current.has(id) && !isPendingExerciseId(id));
    if (missing.length === 0) return;
    missing.forEach((id) => requested.current.add(id));
    // Sin cancelar en el cleanup: cada id se pide una sola vez (con el doble efecto de StrictMode,
    // cancelar descartaba la única respuesta) y el resultado es válido aunque cambie la lista.
    getLastPerformanceAction(missing, excludeActivityId)
      .then((r) => {
        if (r.ok) setPrevious((p) => ({ ...p, ...r.data }));
      })
      .catch(() => missing.forEach((id) => requested.current.delete(id)));
  }, [idsKey, excludeActivityId]);

  return previous;
}
