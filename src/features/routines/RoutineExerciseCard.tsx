"use client";
import { Button, Card, IconButton } from "@/src/components/ui";
import { ExerciseNameButton } from "@/src/features/exercises";
import type { ExerciseDraft } from "@/src/features/workout/state";
import { restHeader, sharedRest, type EditorAction } from "./editor";
import type { EditorSheet } from "./EditorSheets";
import { RoutineSetGrid } from "./RoutineSetGrid";

/** Un ejercicio del editor de rutinas. */
export function RoutineExerciseCard({
  exercise: e,
  isNew,
  dispatch,
  onSheet,
}: {
  exercise: ExerciseDraft;
  /** Importado y todavía sin crear: no tiene ficha que mostrar. */
  isNew: boolean;
  dispatch: React.Dispatch<EditorAction>;
  onSheet(sheet: EditorSheet): void;
}) {
  const { name } = e.exercise;
  return (
    <Card as="section">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-title text-[min(1.125rem,7vw)] leading-tight break-words">{isNew ? name : <ExerciseNameButton exerciseId={e.exercise.id} name={name} />}</h3>
          <p className="text-ui-xs text-on-tone">
            {restHeader(sharedRest(e))}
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
      <RoutineSetGrid exercise={e} dispatch={dispatch} onKind={(setKey) => onSheet({ type: "set", key: e.key, setKey })} />
      <Button variant="secondary" fullWidth icon="plus" className="mt-3" onClick={() => dispatch({ type: "addSet", exerciseKey: e.key })}>
        Serie
      </Button>
    </Card>
  );
}
