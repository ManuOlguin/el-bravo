"use client";
import { useState } from "react";
import { ActionMenu, Button, cn, type ActionMenuItem } from "@/src/components/ui";
import { ExerciseNameButton } from "@/src/features/exercises";
import { isPendingExerciseId } from "@/src/features/routines-share/match";
import { DropRows, NoWeight } from "../DropRows";
import { setLabels, type PreviousSetLike } from "../format";
import { SetHoldZone } from "../SetHoldZone";
import { SetKindSheet } from "../SetKindSheet";
import { SetNumberField } from "../SetNumberField";
import { heldRow, logColumns, setField } from "../set-row-style";
import { holdClass, sortAnchor, useHold, type SortControls } from "../sort";
import { isEmptySet, type ExerciseDraft, type SetDraft, type WorkoutAction } from "../state";

type Props = {
  exercise: ExerciseDraft;
  previous?: PreviousSetLike[];
  dispatch: React.Dispatch<WorkoutAction>;
  /** Ejecuta el cambio y muestra un toast con "Deshacer". */
  undoable(action: WorkoutAction, message: string): void;
};

function LogSetRow({ exercise: ex, set, label, previous, dispatch, undoable, errorOf }: Omit<Props, "previous"> & { set: SetDraft; label: string; previous?: PreviousSetLike; errorOf(field: string): string | undefined }) {
  const [kindOpen, setKindOpen] = useState(false);
  // La hoja se monta recién con el primer toque: puede haber decenas de series.
  const [mounted, setMounted] = useState(false);
  const [pressing, setPressing] = useState(false);
  const openKind = () => {
    setMounted(true);
    setKindOpen(true);
  };
  const { name, measureType, tracksWeight } = ex.exercise;
  const main = measureType === "duration" ? "durationSeconds" : "reps";
  const of = `serie ${label} de ${name}`;
  const change = (patch: Partial<Omit<SetDraft, "key">>) => dispatch({ type: "updateSet", exerciseKey: ex.key, setKey: set.key, patch });
  const error = errorOf("weightKg") ?? errorOf(main) ?? errorOf("drops");
  return (
    <li className={cn(pressing && cn(heldRow, "rounded-[14px] ring-[5px]"))}>
      <div className={logColumns}>
        <SetHoldZone onHold={openKind} onPressing={setPressing} className="-mr-2 -ml-2.5 pr-2 pl-2.5">
          <button
            type="button"
            aria-label={`Tipo de la ${of}`}
            aria-haspopup="dialog"
            onClick={openKind}
            className="h-12 w-11 rounded-xl font-number text-ui-sm"
          >
            {label}
          </button>
        </SetHoldZone>
        {tracksWeight ? (
          <SetNumberField label={`Kilos, ${of}`} decimals value={set.weightKg} placeholder={previous?.weightKg} invalid={!!errorOf("weightKg")} onChange={(weightKg) => change({ weightKg })} className={setField()} />
        ) : (
          <NoWeight />
        )}
        <SetNumberField
          label={`${main === "reps" ? "Repeticiones" : "Segundos"}, ${of}`}
          value={set[main]}
          placeholder={previous?.[main]}
          invalid={!!errorOf(main)}
          onChange={(v) => change({ [main]: v })}
          className={setField()}
        />
      </div>
      {error && (
        <p role="alert" className="py-1 text-right text-ui-xs font-semibold text-danger-text">
          {error}
        </p>
      )}
      {set.kind === "drop" && (
        <DropRows
          log
          setLabel={label}
          exerciseName={name}
          measure={measureType === "duration" ? "duration" : "reps"}
          tracksWeight={tracksWeight}
          drops={set.drops}
          previous={previous?.drops}
          onChange={(drops) => change({ drops })}
        />
      )}
      {mounted && (
        <SetKindSheet
          open={kindOpen}
          title={`Serie ${label} · ${name}`}
          value={set.kind}
          onPick={(kind) => change({ kind })}
          onRemove={() => undoable({ type: "removeSet", exerciseKey: ex.key, setKey: set.key }, `Quitaste la serie ${label}.`)}
          onClose={() => setKindOpen(false)}
        />
      )}
    </li>
  );
}

/** Un ejercicio de un entrenamiento que ya pasó: sus series, sin cronómetro ni tildes. Todo lo cargado cuenta como hecho. */
export function LogExercise({
  exercise: ex,
  errorIndex,
  errors,
  previous,
  dispatch,
  undoable,
  sort,
}: Props & {
  sort?: SortControls;
  /** Su lugar en lo que se manda: los ejercicios vacíos no van, y los errores vienen numerados sin ellos. */
  errorIndex: number;
  errors: Record<string, string[]>;
}) {
  const { name, id, measureType } = ex.exercise;
  const sent = ex.sets.filter((s) => !isEmptySet(s));
  const hold = useHold(sort?.hold);
  const labels = setLabels(ex.sets);
  const items: ActionMenuItem[] = [
    ...(sort ? [{ id: "sort", label: "Ordenar", onSelect: sort.open }] : []),
    { id: "remove", label: "Quitar", danger: true, onSelect: () => undoable({ type: "removeExercise", key: ex.key }, `Quitaste ${name}.`) },
  ];
  return (
    <section aria-label={name} className="rounded-card bg-surface-1 px-2.5 pt-4 pb-3">
      <div className="flex items-start gap-2 pl-1">
        <h3 {...hold} {...sortAnchor} className={cn("-my-2 min-w-0 flex-1 py-2 font-title text-ui-md break-words", holdClass)}>{isPendingExerciseId(id) ? name : <ExerciseNameButton exerciseId={id} name={name} />}</h3>
        <ActionMenu label={`Opciones de ${name}`} title={name} items={items} className="-mt-3" />
      </div>
      <div aria-hidden="true" className={cn(logColumns, "mt-1 text-[length:min(var(--text-ui-xs),15px)] text-fg-muted")}>
        <span />
        <span className="text-center">Kilos</span>
        <span className="text-center">{measureType === "duration" ? "Seg." : "Reps"}</span>
      </div>
      <ul className="mt-1 grid grid-cols-1 gap-1.5">
        {ex.sets.map((set, i) => (
          <LogSetRow
            key={set.key}
            exercise={ex}
            set={set}
            label={labels[i]}
            previous={previous?.[i]}
            dispatch={dispatch}
            undoable={undoable}
            errorOf={(field) => {
              const j = sent.indexOf(set);
              const at = `exercises.${errorIndex}.sets.${j}.${field}`;
              return j < 0 ? undefined : Object.entries(errors).find(([k]) => k === at || k.startsWith(`${at}.`))?.[1][0];
            }}
          />
        ))}
      </ul>
      <Button variant="plain" size="sm" icon="plus" fullWidth className="mt-1.5" aria-label={`Agregar una serie a ${name}`} onClick={() => dispatch({ type: "addSet", exerciseKey: ex.key })}>
        Serie
      </Button>
    </section>
  );
}
