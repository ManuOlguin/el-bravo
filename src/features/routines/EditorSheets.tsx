"use client";
import { Button, Field, Sheet, SheetOption, Textarea, toast } from "@/src/components/ui";
import { ExerciseInfoBody } from "@/src/features/exercises";
import { isPendingExerciseId } from "@/src/features/routines-share/match";
import { setLabels } from "@/src/features/workout/format";
import type { ExerciseDraft, WorkoutAction, WorkoutDraft } from "@/src/features/workout/state";
import { undoRemoval } from "@/src/features/workout/undo";
import { KIND_OPTIONS, restHeader, restOptions, sharedRest, type EditorAction } from "./editor";

export type EditorSheet = { type: "exercise" | "rest" | "note" | "info"; key: string } | { type: "set"; key: string; setKey: string };

type Props = {
  draft: WorkoutDraft;
  sheet: EditorSheet | null;
  onSheet(sheet: EditorSheet | null): void;
  onReplace(exerciseKey: string): void;
  dispatch: React.Dispatch<EditorAction>;
};

const titleOf = (e: ExerciseDraft, sheet: EditorSheet) => {
  if (sheet.type === "rest") return "Descanso entre series";
  if (sheet.type === "note") return `Nota fija · ${e.exercise.name}`;
  if (sheet.type === "set") return `Serie ${setLabels(e.sets)[e.sets.findIndex((s) => s.key === sheet.setKey)] ?? ""} · ${e.exercise.name}`;
  return e.exercise.name;
};

/** Las hojas del editor. Es siempre la misma `Sheet`: pasar del menú al descanso cambia lo de adentro y no suma otra entrada al historial. */
export function EditorSheets({ draft, sheet, onSheet, onReplace, dispatch }: Props) {
  const index = draft.exercises.findIndex((x) => x.key === sheet?.key);
  const e = draft.exercises[index];
  const open = !!sheet && !!e;
  return (
    <Sheet open={open} onClose={() => onSheet(null)} title={open ? titleOf(e, sheet) : "Ejercicio"}>
      {open ? <Content {...{ draft, sheet, onSheet, onReplace, dispatch, e, index }} /> : null}
    </Sheet>
  );
}

function Content({ draft, sheet, onSheet, onReplace, dispatch, e, index }: Props & { sheet: EditorSheet; e: ExerciseDraft; index: number }) {
  const close = () => onSheet(null);
  const removed = (message: string, action: WorkoutAction) => {
    const undo = undoRemoval(draft, action);
    dispatch(action);
    toast.success(message, undo ? { action: { label: "Deshacer", onClick: () => dispatch(undo) } } : undefined);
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

  const rest = sharedRest(e);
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
      <div className="-mx-3">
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
        <div className="mx-3 mt-3 border-t border-fg/10" />
        {e.sets.length > 1 ? (
          <SheetOption danger onClick={() => removed("Quitaste la serie", { type: "removeSet", exerciseKey: e.key, setKey: set.key })}>
            Quitar esta serie
          </SheetOption>
        ) : (
          <p className="px-3 py-2 text-ui-xs text-fg-muted">Es la única serie. Para sacarla, quitá el ejercicio.</p>
        )}
      </div>
    );
  }

  const move = (dir: -1 | 1) => {
    dispatch({ type: "moveExercise", key: e.key, dir });
    close();
  };
  return (
    <div className="-mx-3">
      <SheetOption detail={rest === "varies" ? "Varía por serie" : restHeader(rest).replace("Descanso ", "")} onClick={() => onSheet({ type: "rest", key: e.key })}>
        Descanso
      </SheetOption>
      <SheetOption detail={e.notes.trim() || undefined} onClick={() => onSheet({ type: "note", key: e.key })}>
        Nota fija
      </SheetOption>
      {index > 0 ? <SheetOption onClick={() => move(-1)}>Subir</SheetOption> : null}
      {index < draft.exercises.length - 1 ? <SheetOption onClick={() => move(1)}>Bajar</SheetOption> : null}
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
        <SheetOption danger onClick={() => removed(`Quitaste ${e.exercise.name}`, { type: "removeExercise", key: e.key })}>
          Quitar
        </SheetOption>
      </div>
    </div>
  );
}
