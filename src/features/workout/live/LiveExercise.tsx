"use client";
import { useState } from "react";
import { Button, Icon, IconButton, cn } from "@/src/components/ui";
import { ExerciseNameButton } from "@/src/features/exercises";
import { isPendingExerciseId } from "@/src/features/routines-share/match";
import { restSummary, setLabels, shortDate, type PreviousSetLike } from "../format";
import { holdClass, sortAnchor, useHold, type SortControls } from "../sort";
import type { CompletionResult } from "../set-completion";
import { altRows } from "../set-row-style";
import { cardSuperset } from "../superset";
import type { ExerciseDraft, WorkoutAction } from "../state";
import type { NoteEntry } from "../types";
import { ExerciseSheets, type ExerciseSheet } from "./ExerciseSheets";
import { LiveSetHeader, LiveSetRow } from "./LiveSetRow";

/** Un ejercicio del entrenamiento en vivo: nombre, notas y sus series. Lo que ya estaba hecho al entrar va en un renglón. */
export function LiveExercise({
  exercise: ex,
  superset,
  routineName,
  today,
  previous,
  notesLog,
  nextSetKey,
  collapsed,
  onExpand,
  dispatch,
  onSetDone,
  onReplace,
  undoable,
  sort,
}: {
  exercise: ExerciseDraft;
  /** Si va en superserie: el descanso es uno solo, y lo muestra el último. */
  superset?: ReturnType<typeof cardSuperset>;
  routineName: string;
  /** Fecha local del entrenamiento, para mostrar las de las notas. */
  today: string;
  previous?: PreviousSetLike[];
  /** Notas de entrenamientos anteriores de este ejercicio en esta rutina, la más nueva primero. */
  notesLog: NoteEntry[];
  /** Clave de la serie que toca ahora en todo el entrenamiento. */
  nextSetKey: string | null;
  collapsed: boolean;
  onExpand(): void;
  dispatch: React.Dispatch<WorkoutAction>;
  onSetDone(exercise: ExerciseDraft, index: number): CompletionResult;
  onReplace(key: string): void;
  /** Ejecuta el cambio y muestra un toast con "Deshacer". */
  undoable(action: WorkoutAction, message: string): void;
  sort?: SortControls;
}) {
  const [sheet, setSheet] = useState<ExerciseSheet | null>(null);
  /** La serie que se quiso tildar sin saber cuánto fue. */
  const [asking, setAsking] = useState<{ setKey: string; field: "reps" | "durationSeconds" } | null>(null);
  const hold = useHold(sort?.hold);
  const { name, id, measureType } = ex.exercise;
  const done = ex.sets.filter((s) => s.completed).length;
  const isCurrent = ex.sets.some((s) => s.key === nextSetKey);
  const lastNote = notesLog[0];
  const alt = altRows(ex.sets);
  const labels = setLabels(ex.sets);

  if (collapsed)
    return (
      <button type="button" {...hold} {...sortAnchor} data-exercise aria-expanded={false} onClick={onExpand} className={cn("flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface-1 py-2 pr-4 pl-2.5 text-left", holdClass)}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
          <Icon name="check" size={18} />
        </span>
        <span className="min-w-0 flex-1 text-ui-sm font-semibold break-words">{name}</span>
        <span className="shrink-0 text-ui-xs text-fg-muted">{ex.sets.length === 1 ? "1 serie" : `${ex.sets.length} series`}</span>
      </button>
    );

  return (
    <section data-exercise aria-label={name} className={cn("rounded-card px-2.5 pt-4 pb-3", isCurrent ? "bg-surface-2" : "bg-surface-1")}>
      <div className="flex flex-wrap items-start justify-end">
        <div {...hold} {...sortAnchor} className={cn("mr-2 min-w-[min(100%,9rem)] flex-1", holdClass)}>
          <h2 className={cn("min-w-0 font-title break-words", isCurrent ? "text-ui-lg" : "text-ui-md")}>{isPendingExerciseId(id) ? name : <ExerciseNameButton exerciseId={id} name={name} />}</h2>
          <p className="mt-1 text-ui-xs text-fg-muted">
            {done} de {ex.sets.length} · {restSummary(superset ? superset.shown : ex.restSeconds, "live")}
          </p>
        </div>
        <IconButton
          label={ex.notes ? `Nota de hoy de ${name}, ya escrita` : `Nota de hoy de ${name}`}
          icon="pencil"
          aria-haspopup="dialog"
          onClick={() => setSheet("note")}
          className={cn("-mt-2.5 w-11", ex.notes ? "text-primary" : "text-fg-muted")}
        />
        <ExerciseSheets
          exercise={ex}
          superset={superset}
          notesLog={notesLog}
          sheet={sheet}
          onSheet={setSheet}
          onNote={(notes) => dispatch({ type: "updateExercise", key: ex.key, patch: { notes: notes.trim() } })}
          onRest={(restSeconds) => dispatch(superset ? { type: "setSupersetRest", key: ex.key, seconds: restSeconds } : { type: "updateExercise", key: ex.key, patch: { restSeconds } })}
          onSort={sort?.open}
          onReplace={() => onReplace(ex.key)}
          onRemove={() => undoable({ type: "removeExercise", key: ex.key }, `Quitaste ${name}.`)}
          className="-mt-2.5 -mr-1 w-11"
        />
      </div>

      {ex.notes && (
        <button type="button" aria-label={`Nota de hoy: ${ex.notes}. Cambiar`} onClick={() => setSheet("note")} className="min-h-11 w-full text-left text-ui-sm break-words">
          <b>Hoy:</b> {ex.notes}
        </button>
      )}
      {lastNote && (
        <button type="button" onClick={() => setSheet("notes")} className="min-h-11 w-full text-left text-ui-xs text-fg-muted">
          <span className="line-clamp-2 break-words">
            <b className="underline underline-offset-4">Nota, {shortDate(lastNote.localDate, today)}</b>: {lastNote.note}
          </span>
        </button>
      )}
      {ex.baseNotes && <p className="mt-1 text-ui-sm break-words whitespace-pre-line">{ex.baseNotes}</p>}

      <div className="mt-1.5">
        <LiveSetHeader measure={measureType === "duration" ? "duration" : "reps"} />
      </div>
      <ul className="grid grid-cols-1 gap-1.5">
        {ex.sets.map((set, i) => (
          <LiveSetRow
            key={set.key}
            label={labels[i]}
            exercise={ex}
            routineName={routineName}
            set={set}
            previous={previous?.[i]}
            alt={alt[i]}
            state={set.completed ? "done" : set.key === nextSetKey ? "next" : "pending"}
            missing={asking?.setKey === set.key && !set.completed && set[asking.field] === null ? asking.field : undefined}
            onChange={(patch) => dispatch({ type: "updateSet", exerciseKey: ex.key, setKey: set.key, patch })}
            onToggle={() => {
              const r = onSetDone(ex, i);
              setAsking(r.ok ? null : { setKey: set.key, field: r.missing });
            }}
            onRemove={() => undoable({ type: "removeSet", exerciseKey: ex.key, setKey: set.key }, `Borraste la serie ${labels[i]}.`)}
          />
        ))}
      </ul>
      <Button
        variant="plain"
        size="sm"
        icon="plus"
        fullWidth
        className="mt-1.5"
        aria-label={`Agregar una serie a ${name}`}
        onClick={() => dispatch({ type: "addSet", exerciseKey: ex.key })}
      >
        Serie
      </Button>
    </section>
  );
}
