"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Skeleton } from "@/src/components/ui";
import { getRoutineSetHistoryAction } from "@/src/server/actions/activities";
import { KIND_LABEL, setFullText, shortDate, todayLocalDate } from "./format";
import type { SetHistoryEntry } from "./types";

type State = { status: "loading" } | { status: "error" } | { status: "ready"; entries: SetHistoryEntry[] };

const ROW = "flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-well px-3.5 py-2";

/**
 * Las últimas veces que se hizo ESTA serie de ESTA rutina. Los datos se piden al montarse: va adentro de una hoja abierta.
 * `linkWorkouts={false}` durante un entrenamiento: tocar una fila no saca de la pantalla.
 */
export function SetHistoryList({
  routineSetId,
  routineName,
  linkWorkouts = true,
}: {
  routineSetId: string;
  routineName?: string;
  linkWorkouts?: boolean;
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const routine = routineName || "esta rutina";

  useEffect(() => {
    let active = true;
    getRoutineSetHistoryAction(routineSetId)
      .then((r) => active && setState(r.ok ? { status: "ready", entries: r.data } : { status: "error" }))
      .catch(() => active && setState({ status: "error" }));
    return () => {
      active = false;
    };
  }, [routineSetId, attempt]);

  if (state.status === "loading")
    return (
      <div className="grid gap-1.5" aria-busy="true">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <span className="sr-only">Cargando…</span>
      </div>
    );
  if (state.status === "error")
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-ui-sm text-fg-muted">No pudimos cargar el historial. Revisá tu conexión.</p>
        <Button
          variant="secondary"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
        >
          Reintentar
        </Button>
      </div>
    );
  if (state.entries.length === 0)
    return <p className="text-ui-sm text-fg-muted">Todavía no hiciste esta serie. Cuando entrenes {routine}, la vas a ver acá.</p>;

  const today = todayLocalDate();
  return (
    <>
      <p className="text-ui-sm text-fg-muted">Las últimas veces que hiciste esta serie en {routine}.</p>
      <ol className="mt-3 grid gap-1.5">
        {state.entries.map((e) => {
          const content = (
            <>
              <span className="w-20 shrink-0 text-ui-sm text-fg-muted">{shortDate(e.localDate, today)}</span>
              <span className="min-w-[min(100%,6rem)] flex-1 font-number text-ui-md break-words">{setFullText(e)}</span>
              {e.kind !== "normal" && <span className="shrink-0 rounded-full bg-fg/10 px-2.5 py-1 text-ui-xs font-semibold">{KIND_LABEL[e.kind]}</span>}
            </>
          );
          return (
            <li key={e.activityId}>
              {linkWorkouts ? (
                <Link href={`/workout/${e.activityId}`} className={ROW}>
                  {content}
                </Link>
              ) : (
                <div className={ROW}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
