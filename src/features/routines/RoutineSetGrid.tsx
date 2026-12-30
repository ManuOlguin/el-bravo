"use client";
import { useState } from "react";
import { Button, IconButton, NumberInput, cn } from "@/src/components/ui";
import { KIND_LABEL, setLabels } from "@/src/features/workout/format";
import { SetHoldZone } from "@/src/features/workout/SetHoldZone";
import { heldRow } from "@/src/features/workout/set-row-style";
import { blankDrop, type ExerciseDraft, type SetDraft, type WorkoutAction } from "@/src/features/workout/state";
import { MAX_DROPS, type DropStep } from "@/src/lib/sets";

type Values = { weightKg: number | null; reps: number | null; durationSeconds: number | null };

const cell =
  "min-w-0 [&_input]:min-h-12 [&_input]:rounded-[14px] [&_input]:px-1 [&_input]:text-center [&_input]:font-number [&_input]:text-[min(1.125rem,6.4vw)] [&_input]:normal-nums [&_input]:shadow-[inset_0_0_0_2px_var(--color-outline)]";

/** Las series de un ejercicio: tipo, kilos y reps (o segundos). */
export function RoutineSetGrid({
  exercise: e,
  dispatch,
  onKind,
}: {
  exercise: ExerciseDraft;
  dispatch: React.Dispatch<WorkoutAction>;
  onKind(setKey: string): void;
}) {
  const labels = setLabels(e.sets);
  /** La serie que se está manteniendo apretada. */
  const [pressing, setPressing] = useState<string | null>(null);
  const { tracksWeight } = e.exercise;
  const byTime = e.exercise.measureType === "duration";
  const valueKey = byTime ? "durationSeconds" : "reps";
  const unit = byTime ? "Segundos" : "Repeticiones";

  const inputs = (v: Values, of: string, onChange: (patch: Partial<Values>) => void) => (
    <>
      {tracksWeight ? (
        <NumberInput value={v.weightKg} onChange={(weightKg) => onChange({ weightKg })} min={0} max={1000} aria-label={`Kilos de la ${of}`} className={cell} />
      ) : (
        <span className="grid min-h-12 place-items-center text-ui-md text-on-tone">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Sin peso</span>
        </span>
      )}
      <NumberInput
        value={v[valueKey]}
        onChange={(n) => onChange({ [valueKey]: n === null ? null : Math.round(n) })}
        min={1}
        max={byTime ? 36000 : 1000}
        step={1}
        aria-label={`${unit} de la ${of}`}
        className={cell}
      />
    </>
  );

  return (
    <div className="mt-2 grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-[8px]">
      <span className="contents text-center text-ui-xs font-semibold text-on-tone">
        <span>Serie</span>
        <span>Kilos</span>
        <span>{byTime ? "Segundos" : "Reps"}</span>
      </span>
      {e.sets.map((s, i) => {
        const label = labels[i];
        const patch = (p: Partial<Omit<SetDraft, "key">>) => dispatch({ type: "updateSet", exerciseKey: e.key, setKey: s.key, patch: p });
        const setDrops = (drops: DropStep[]) => patch({ drops });
        return (
          // Las bajadas van adentro: son de esta serie.
          <div key={s.key} className={cn("col-span-full grid grid-cols-subgrid items-center gap-y-[8px] rounded-[14px]", pressing === s.key && cn(heldRow, "ring-[5px]"))}>
            <SetHoldZone onHold={() => onKind(s.key)} onPressing={(on) => setPressing(on ? s.key : null)} className="-mr-[8px] -ml-4 pr-[8px] pl-4">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Serie ${label}, ${KIND_LABEL[s.kind]}. Cambiar tipo`}
                onClick={() => onKind(s.key)}
                className="grid min-h-12 w-[44px] place-items-center justify-self-center rounded-[14px] font-number text-ui-sm active:bg-fg/12"
              >
                {label}
              </button>
            </SetHoldZone>
            {inputs(s, `serie ${label}`, patch)}
            {s.kind === "drop" ? (
              <>
                {s.drops.map((d, j) => (
                  <div key={j} className="contents">
                    <IconButton
                      icon="close"
                      label={j === s.drops.length - 1 ? `Quitar última bajada de la serie ${label}` : `Quitar bajada ${j + 1} de la serie ${label}`}
                      className="h-[44px] w-[44px] justify-self-center"
                      onClick={() => setDrops(s.drops.filter((_, k) => k !== j))}
                    />
                    {inputs(d, `bajada ${j + 1} de la serie ${label}`, (p) => setDrops(s.drops.map((x, k) => (k === j ? { ...x, ...p } : x))))}
                  </div>
                ))}
                {s.drops.length < MAX_DROPS ? (
                  <Button
                    variant="plain"
                    size="sm"
                    icon="plus"
                    aria-label={`Agregar bajada a la serie ${label}`}
                    className="col-span-2 col-start-2"
                    onClick={() => setDrops([...s.drops, blankDrop()])}
                  >
                    Bajada
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
