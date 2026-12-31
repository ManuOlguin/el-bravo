"use client";
import { Button, Field, Sheet, SheetOption, Textarea } from "@/src/components/ui";
import { ExerciseInfoBody } from "@/src/features/exercises";
import { isPendingExerciseId } from "@/src/features/routines-share/match";
import { setLabels } from "@/src/features/workout/format";
import { SetSheetBody } from "@/src/features/workout/SetSheetBody";
import { cardSuperset } from "@/src/features/workout/superset";
import type { ExerciseDraft, WorkoutAction, WorkoutDraft } from "@/src/features/workout/state";
import { KIND_OPTIONS, restHeader, restOptions, sharedRest, type EditorAction } from "./editor";

export type EditorSheet = { type: "exercise" | "rest" | "note" | "info"; key: string } | { type: "set"; key: string; setKey: string };

type Props = {
  draft: WorkoutDraft;
  sheet: EditorSheet | null;
  onSheet(sheet: EditorSheet | null): void;
  onReplace(exerciseKey: string): void;
  /** Abre la lista para ordenar, con este marcado. Sin él hay un solo ejercicio. */
  onSort?(exerciseKey: string): void;
  dispatch: React.Dispatch<EditorAction>;
  /** Ejecuta el cambio y muestra un toast con "Deshacer". */
  undoable(action: WorkoutAction, message: string): void;
};

const labelOf = (e: ExerciseDraft, setKey: string) => setLabels(e.sets)[e.sets.findIndex((s) => s.key === setKey)] ?? "";

const titleOf = (e: ExerciseDraft, sheet: EditorSheet, joined: boolean) => {
  if (sheet.type === "rest") return joined ? "Descanso de la superserie" : "Descanso entre series";
  if (sheet.type === "note") return `Nota fija · ${e.exercise.name}`;
  if (sheet.type === "set") return `Serie ${labelOf(e, sheet.setKey)} · ${e.exercise.name}`;
  return e.exercise.name;
};

/** Las hojas del editor. Es siempre la misma `Sheet`: pasar del menú al descanso cambia lo de adentro y no suma otra entrada al historial. */
export function EditorSheets({ draft, sheet, onSheet, onReplace, onSort, dispatch, undoable }: Props) {
  const index = draft.exercises.findIndex((x) => x.key === sheet?.key);
  const e = draft.exercises[index] as ExerciseDraft | undefined;
  const open = !!sheet && !!e;
  const superset = open ? cardSuperset(draft.exercises, index) : null;
  return (
    <Sheet open={open} onClose={() => onSheet(null)} title={open ? titleOf(e, sheet, superset !== null) : "Ejercicio"}>
      {open ? <Content {...{ sheet, onSheet, onReplace, onSort, dispatch, undoable, e, superset }} /> : null}
    </Sheet>
  );
}

function Content({ sheet, onSheet, onReplace, onSort, dispatch, undoable, e, superset }: Omit<Props, "draft"> & { sheet: EditorSheet; e: ExerciseDraft; superset: ReturnType<typeof cardSuperset> }) {
  const close = () => onSheet(null);
  const remove = (action: WorkoutAction, message: string) => {
    undoable(action, message);
    close();
  };

  if (sheet.type === "info") return <ExerciseInfoBody exerciseId={e.exercise.id} />;

  if (sheet.type === "note")
    return (
      <div className="grid grid-cols-1 gap-3">
        <Field label="Se ve cada vez que hacés la rutina" htmlFor="routine-exercise-note">
          <Textarea rows={3} maxLength={500} value={e.notes} onChange={(x) => dispatch({ type: "updateExercise", key: e.key, patch: { notes: x.target.value } })} />
        </Field>
        <Button size="lg" fullWidth onClick={close}>
          Listo
        </Button>
      </div>
    );

  const rest = superset?.restSeconds ?? sharedRest(e);
  if (sheet.type === "rest")
    return (
      <div className="-mx-3">
        {rest === "varies" ? <p className="px-3 pb-2 text-ui-sm text-fg-muted">Ahora varía por serie. El que elijas queda para todas.</p> : null}
        {restOptions(rest === "varies" ? null : rest).map((o) => (
          <SheetOption
            key={o.seconds}
            selected={rest === o.seconds}
            onClick={() => {
              dispatch({ type: "setRest", key: e.key, seconds: o.seconds });
              close();
            }}
          >
            {o.label}
          </SheetOption>
        ))}
      </div>
    );

  if (sheet.type === "set") {
    const set = e.sets.find((s) => s.key === sheet.setKey);
    if (!set) return null;
    return (
      <SetSheetBody onRemove={e.sets.length > 1 ? () => remove({ type: "removeSet", exerciseKey: e.key, setKey: set.key }, `Borraste la serie ${labelOf(e, set.key)}.`) : null}>
        {KIND_OPTIONS.map((k) => (
          <SheetOption
            key={k.kind}
            detail={k.detail}
            selected={set.kind === k.kind}
            onClick={() => {
              dispatch({ type: "updateSet", exerciseKey: e.key, setKey: set.key, patch: { kind: k.kind } });
              close();
            }}
          >
            {k.label}
          </SheetOption>
        ))}
      </SetSheetBody>
    );
  }

  return (
    <div className="-mx-3">
      <SheetOption detail={superset ? superset.text : rest === "varies" ? "Varía por serie" : restHeader(rest).replace("Descanso ", "")} onClick={() => onSheet({ type: "rest", key: e.key })}>
        Descanso
      </SheetOption>
      <SheetOption detail={e.notes.trim() || undefined} onClick={() => onSheet({ type: "note", key: e.key })}>
        Nota fija
      </SheetOption>
      {onSort ? (
        <SheetOption
          onClick={() => {
            close();
            onSort(e.key);
          }}
        >
          Ordenar
        </SheetOption>
      ) : null}
      {isPendingExerciseId(e.exercise.id) ? null : <SheetOption onClick={() => onSheet({ type: "info", key: e.key })}>Cómo se hace</SheetOption>}
      <SheetOption
        onClick={() => {
          close();
          onReplace(e.key);
        }}
      >
        Cambiar ejercicio
      </SheetOption>
      <div className="mt-2">
        <SheetOption danger onClick={() => remove({ type: "removeExercise", key: e.key }, `Quitaste ${e.exercise.name}`)}>
          Quitar
        </SheetOption>
      </div>
    </div>
  );
}
