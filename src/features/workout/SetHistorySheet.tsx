"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Pill, Sheet, Skeleton } from "@/src/components/ui";
import { getRoutineSetHistoryAction } from "@/src/server/actions/activities";
import { KIND_LABEL, setText, shortDate, todayLocalDate } from "./format";
import type { SetHistoryEntry } from "./types";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; entries: SetHistoryEntry[] };

/**
 * Botón que abre las últimas veces que se hizo ESTA serie de ESTA rutina. Los datos se piden al abrir.
 * `linkWorkouts={false}` durante un entrenamiento: tocar una fila no saca de la pantalla.
 */
export function SetHistoryButton({
  routineSetId,
  label,
  exerciseName,
  linkWorkouts = true,
  className,
  children,
}: {
  routineSetId: string;
  label: string;
  exerciseName: string;
  linkWorkouts?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // El diálogo se monta recién con el primer toque: una rutina puede tener decenas de series.
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<State>({ status: "loading" });

  const load = async () => {
    setState({ status: "loading" });
    try {
      const r = await getRoutineSetHistoryAction(routineSetId);
      setState(r.ok ? { status: "ready", entries: r.data } : { status: "error", message: r.error });
    } catch {
      setState({ status: "error", message: "No pudimos cargar el historial. Revisá tu conexión." });
    }
  };

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={`Historial de la serie ${label} de ${exerciseName}`}
        title="Historial de esta serie"
        onClick={() => {
          setMounted(true);
          setOpen(true);
          void load();
        }}
      >
        {children}
      </button>
      {mounted && (
        // Los toques dentro del diálogo no llegan a la fila (deslizarla muestra "Eliminar").
        <div className="contents" onTouchStart={(e) => e.stopPropagation()}>
          <Sheet open={open} onClose={() => setOpen(false)} title={`${exerciseName} · Serie ${label}`}>
            {state.status === "loading" ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <span className="sr-only">Cargando…</span>
              </div>
            ) : state.status === "error" ? (
              <div className="space-y-3 text-center">
                <p className="text-sm text-fg-muted">{state.message}</p>
                <Button variant="secondary" size="sm" onClick={() => void load()}>
                  Reintentar
                </Button>
              </div>
            ) : state.entries.length === 0 ? (
              <p className="text-sm text-fg-muted">Todavía no hiciste esta serie. Cuando entrenes esta rutina, la vas a ver acá.</p>
            ) : (
              <ol className="divide-y divide-border">
                {state.entries.map((e) => (
                  <li key={e.activityId}>
                    {linkWorkouts ? (
                      <Link href={`/workout/${e.activityId}`} className={ROW}>
                        <EntryContent entry={e} />
                      </Link>
                    ) : (
                      <div className={ROW}>
                        <EntryContent entry={e} />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Sheet>
        </div>
      )}
    </>
  );
}

const ROW = "flex min-h-11 items-center gap-3 py-2 text-sm";

function EntryContent({ entry }: { entry: SetHistoryEntry }) {
  return (
    <>
      <span className="w-20 shrink-0 text-fg-subtle">{shortDate(entry.localDate, todayLocalDate())}</span>
      <span className="min-w-0 flex-1 font-semibold tabular-nums">{setText(entry)}</span>
      {entry.kind !== "normal" && <Pill>{KIND_LABEL[entry.kind]}</Pill>}
    </>
  );
}
