import { joinedToNext, membersAt } from "./superset";
import type { WorkoutAction, WorkoutDraft } from "./state";

const keysBefore = (list: { key: string }[], key: string) => list.slice(0, list.findIndex((x) => x.key === key)).map((x) => x.key);

/**
 * La acción que devuelve lo que `action` quita, o que deshace unir y separar. Vuelve a poner solo eso, en su lugar: lo que
 * se cargó mientras el "Deshacer" estaba a la vista no se pierde. `null` si no hay nada que deshacer.
 */
export function undoRemoval(draft: WorkoutDraft, action: WorkoutAction): WorkoutAction | null {
  if (action.type === "removeExercise") {
    const index = draft.exercises.findIndex((e) => e.key === action.key);
    if (index < 0) return null;
    const mates = membersAt(draft.exercises, index)?.map((e) => e.key).filter((k) => k !== action.key);
    return { type: "restoreExercise", exercise: draft.exercises[index], before: keysBefore(draft.exercises, action.key), ...(mates ? { mates } : {}) };
  }
  if (action.type === "joinNext" || action.type === "splitAfter") {
    const index = draft.exercises.findIndex((e) => e.key === action.key);
    const [above, below] = [draft.exercises[index], draft.exercises[index + 1]];
    if (!above || !below || joinedToNext(draft.exercises, index) === (action.type === "joinNext")) return null;
    return action.type === "joinNext"
      ? { type: "splitAfter", key: action.key, restSeconds: below.superset?.restSeconds }
      : { type: "joinNext", key: action.key, restSeconds: above.superset?.restSeconds };
  }
  if (action.type === "removeSet") {
    const sets = draft.exercises.find((e) => e.key === action.exerciseKey)?.sets ?? [];
    const set = sets.find((s) => s.key === action.setKey);
    return set ? { type: "restoreSet", exerciseKey: action.exerciseKey, set, before: keysBefore(sets, action.setKey) } : null;
  }
  return null;
}
