"use client";
import { Button, Icon } from "@/src/components/ui";
import { formatClock } from "../rest-timer";

/** Al pie del entrenamiento en pausa: hace cuánto, que ese tiempo no cuenta, el descanso que quedó frenado y "Reanudar". */
export function PausedFoot({ pausedForS, restLeftS, onResume }: { pausedForS: number; /** Segundos del descanso frenado; `null` si no había. */ restLeftS: number | null; onResume(): void }) {
  return (
    <section aria-label="En pausa" className="grid grid-cols-1 gap-3 rounded-[20px] bg-well p-3.5">
      <div className="flex items-center gap-3">
        <span className="grid size-[min(2.75rem,44px)] shrink-0 place-items-center rounded-full bg-surface-3">
          <Icon name="pause" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-title text-ui-md">
            En pausa hace{" "}
            <span role="timer" aria-label="Tiempo en pausa" className="tabular-nums">
              {formatClock(pausedForS)}
            </span>
          </p>
          <p className="text-ui-xs text-fg-muted">Este tiempo no cuenta en la duración.</p>
        </div>
      </div>
      {restLeftS !== null && restLeftS > 0 ? (
        <p className="flex min-h-9 items-center gap-2 rounded-2xl bg-surface-2 px-3.5 py-1 text-ui-sm">
          <Icon name="clock" size={18} className="shrink-0 text-fg-muted" />
          <span>
            Descanso frenado: quedan <b className="tabular-nums">{formatClock(restLeftS)}</b>
          </span>
        </p>
      ) : null}
      <Button size="lg" fullWidth icon="play" onClick={onResume}>
        Reanudar
      </Button>
    </section>
  );
}
