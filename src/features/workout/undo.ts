import type { WorkoutAction, WorkoutDraft } from "./state";

const keysBefore = (list: { key: string }[], key: string) => list.slice(0, list.findIndex((x) => x.key === key)).map((x) => x.key);

/**
 * La acción que devuelve lo que `action` quita. Vuelve a poner solo eso, en su lugar: lo que se cargó mientras el
 * "Deshacer" estaba a la vista no se pierde. `null` si `action` no quita nada.
 */
export function undoRemoval(draft: WorkoutDraft, action: WorkoutAction): WorkoutAction | null {
  if (action.type === "removeExercise") {
    const exercise = draft.exercises.find((e) => e.key === action.key);
    return exercise ? { type: "restoreExercise", exercise, before: keysBefore(draft.exercises, action.key) } : null;
  }
  if (action.type === "removeSet") {
    const sets = draft.exercises.find((e) => e.key === action.exerciseKey)?.sets ?? [];
    const set = sets.find((s) => s.key === action.setKey);
    return set ? { type: "restoreSet", exerciseKey: action.exerciseKey, set, before: keysBefore(sets, action.setKey) } : null;
  }
  return null;
}
