"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { LocalDate, WeekKey } from "@/src/lib/time";
import { loadWorkoutMonthAction } from "@/src/server/stats/actions";
import type { HistoryItem } from "@/src/server/stats/history";
import { monthKey, monthTotal, pickedFrom, type Month } from "./calendar";

/** Lo dispara "Semana por semana"; lo escucha el historial. */
export const SHOW_WEEK = "elbravo:show-week";
export const showWeek = (weekKey: WeekKey) => window.dispatchEvent(new CustomEvent<WeekKey>(SHOW_WEEK, { detail: weekKey }));

/** Lo elegido va en la dirección: al abrir un entrenamiento y volver, o al recargar, sigue ahí. No suma pasos atrás. */
function note(day: LocalDate | null, month: Month, last: LocalDate) {
  const url = new URL(window.location.href);
  const set = (key: string, value: string | null) => (value ? url.searchParams.set(key, value) : url.searchParams.delete(key));
  set("dia", day);
  set("mes", month === monthKey(day ?? last) ? null : month);
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

/** Qué mes muestra el calendario, qué día está elegido, y los entrenamientos de ese día o de ese mes. `last`: el último día que se mira, hoy o el final del período. */
export function useMonthHistory(initial: { month: Month; items: HistoryItem[] }, days: Record<LocalDate, number>, last: LocalDate) {
  const params = useSearchParams();
  const [{ day, month }, setView] = useState(() => pickedFrom({ dia: params.get("dia"), mes: params.get("mes") }, days, last));
  const [loaded, setLoaded] = useState<Record<Month, HistoryItem[]>>({ [initial.month]: initial.items });
  const [failed, setFailed] = useState<Month | null>(null);

  // Un día de los costados es de otro mes que el que se ve.
  const wanted = day ? monthKey(day) : month;
  const items = loaded[wanted] ?? (monthTotal(days, wanted) === 0 ? [] : null);
  const missing = items === null && failed !== wanted;

  useEffect(() => {
    if (!missing) return;
    let alive = true;
    loadWorkoutMonthAction(wanted)
      .catch(() => null)
      .then((r) => {
        if (r?.ok) setLoaded((all) => ({ ...all, [wanted]: r.data }));
        else if (alive) setFailed(wanted);
      });
    return () => {
      alive = false;
    };
  }, [missing, wanted]);

  const show = (next: { day: LocalDate | null; month: Month }) => {
    setView(next);
    setFailed(null);
    note(next.day, next.month, last);
  };
  return {
    day,
    month,
    /** `null` mientras se piden, o si no se pudo. */
    items,
    failed: failed === wanted,
    retry: () => setFailed(null),
    /** Cambiar de mes saca el día. */
    showMonth: (m: Month) => show({ day: null, month: m }),
    /** `null`: vuelve al mes. */
    pickDay: (d: LocalDate | null) => show({ day: d, month }),
  };
}
