"use client";
import { Button, Icon, IconButton, cn } from "@/src/components/ui";
import { formatClock } from "../rest-timer";

/** Una rayita por serie, agrupadas por ejercicio. */
function SetProgress({ groups, label }: { groups: { done: number; total: number }[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex min-w-0 flex-1 gap-2">
      {groups.map((g, i) =>
        g.total === 0 ? null : (
          <span key={i} className="flex min-w-0 gap-[3px]" style={{ flexGrow: g.total, flexBasis: 0 }}>
            {Array.from({ length: g.total }, (_, j) => (
              <span key={j} className={cn("h-2 min-w-0 flex-1 rounded-full", j < g.done ? "bg-primary" : "bg-fg/30")} />
            ))}
          </span>
        )
      )}
    </div>
  );
}

const setsText = (n: number) => (n === 1 ? "1 serie" : `${n} series`);

/** Arriba del entrenamiento en vivo: salir, qué rutina es, cuánto va, pausar y "Terminar". */
export function LiveHeader({
  name,
  done,
  total,
  perExercise,
  elapsedS,
  allDone,
  paused,
  onPause,
  onResume,
  onExit,
  onFinish,
}: {
  name: string;
  done: number;
  total: number;
  perExercise: { done: number; total: number }[];
  /** `null` mientras no se leyó el borrador guardado. */
  elapsedS: number | null;
  allDone: boolean;
  paused: boolean;
  onPause(): void;
  onResume(): void;
  onExit(): void;
  onFinish(): void;
}) {
  return (
    <header className="shrink-0 pt-safe">
      <div className="mx-auto max-w-screen-sm px-3 pt-1.5 pb-3">
        <div className="flex flex-wrap items-center justify-end gap-x-1">
          <IconButton label="Salir" icon="chevron-down" onClick={onExit} className="-ml-2" />
          <div className="min-w-[min(100%-4rem,8rem)] flex-1">
            <h1 className="truncate font-title text-ui-md">{name}</h1>
            <p className="text-ui-xs text-fg-muted">
              {paused ? "En pausa · " : ""}
              {done} de {setsText(total)}
            </p>
          </div>
          <p role="timer" aria-label="Tiempo de entrenamiento" className={cn("flex items-center gap-1 pr-1 font-number text-ui-lg tabular-nums", paused && "text-fg-muted")}>
            {paused ? <Icon name="pause" size={18} /> : null}
            {elapsedS === null ? "—" : formatClock(elapsedS)}
          </p>
        </div>
        <div className="mt-1 flex items-center gap-2 pl-1">
          <SetProgress groups={perExercise} label={`${done} de ${setsText(total)} hechas`} />
          {/* En pausa, abajo está "Reanudar" en grande: esta es la misma tecla, chica. */}
          <Button size="sm" variant={paused ? "primary" : "secondary"} aria-label={paused ? "Reanudar" : "Pausar"} disabled={elapsedS === null} onClick={paused ? onResume : onPause} className="min-w-[min(2.75rem,48px)] px-0">
            <Icon name={paused ? "play" : "pause"} size={20} />
          </Button>
          <Button size="sm" variant={allDone && !paused ? "primary" : "secondary"} disabled={elapsedS === null} onClick={onFinish}>
            Terminar
          </Button>
        </div>
      </div>
    </header>
  );
}
