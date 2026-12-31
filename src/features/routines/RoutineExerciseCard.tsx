"use client";
import { Button, Card, IconButton, cn } from "@/src/components/ui";
import { ExerciseNameButton } from "@/src/features/exercises";
import { holdClass, sortAnchor, useHold, type SortControls } from "@/src/features/workout/sort";
import type { ExerciseDraft, WorkoutAction } from "@/src/features/workout/state";
import { restHeader, sharedRest, type EditorAction } from "./editor";
import type { EditorSheet } from "./EditorSheets";
import { RoutineSetGrid } from "./RoutineSetGrid";

/** Un ejercicio del editor de rutinas. */
export function RoutineExerciseCard({
  exercise: e,
  supersetRest,
  isNew,
  dispatch,
  onSheet,
  undoable,
  sort,
}: {
  exercise: ExerciseDraft;
  /** Si va en superserie, lo que descansa después de él: solo el último descansa. */
  supersetRest?: number;
  /** Importado y todavía sin crear: no tiene ficha que mostrar. */
  isNew: boolean;
  dispatch: React.Dispatch<EditorAction>;
  onSheet(sheet: EditorSheet): void;
  /** Ejecuta el cambio y muestra un toast con "Deshacer". */
  undoable(action: WorkoutAction, message: string): void;
  sort?: SortControls;
}) {
  const { name } = e.exercise;
  const hold = useHold(sort?.hold);
  return (
    <Card as="section">
      <div className="flex items-center gap-2">
        <div {...hold} {...sortAnchor} className={cn("min-w-0 flex-1", holdClass)}>
          <h3 className="font-title text-[min(1.125rem,7vw)] leading-tight break-words">{isNew ? name : <ExerciseNameButton exerciseId={e.exercise.id} name={name} />}</h3>
          <p className="text-ui-xs text-on-tone">
            {restHeader(supersetRest ?? sharedRest(e))}
            {isNew ? " · Nuevo: se crea al guardar" : ""}
          </p>
        </div>
        <IconButton icon="more" label={`Opciones de ${name}`} aria-haspopup="dialog" className="-mr-2 h-[48px] w-[48px]" onClick={() => onSheet({ type: "exercise", key: e.key })} />
      </div>
      {e.notes.trim() ? (
        <button type="button" onClick={() => onSheet({ type: "note", key: e.key })} className="min-h-11 w-full text-left text-ui-sm break-words whitespace-pre-line">
          {e.notes}
        </button>
      ) : null}
      <RoutineSetGrid exercise={e} dispatch={dispatch} undoable={undoable} onKind={(setKey) => onSheet({ type: "set", key: e.key, setKey })} />
      <Button variant="secondary" fullWidth icon="plus" className="mt-3" onClick={() => dispatch({ type: "addSet", exerciseKey: e.key })}>
        Serie
      </Button>
    </Card>
  );
}
