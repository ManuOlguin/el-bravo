import type { ActivityInput } from "@/src/schemas/workout";
import { toActivityInput, workoutReducer, type WorkoutDraft } from "./state";

/**
 * Lo que se manda al terminar: solo las series hechas. No toca el borrador, que se guarda entero en el teléfono
 * hasta que el servidor confirme. Lanza `WorkoutDraftError` si falta algo.
 */
export function finishedInput(draft: WorkoutDraft, opts: { categoryId: string; needsName?: boolean; endMs: number; tz: string; /** La duración cargada a mano. */ minutes?: number }): ActivityInput {
  return toActivityInput(
    workoutReducer({ ...draft, activityCategoryId: opts.categoryId }, { type: "finishLive", nowMs: opts.endMs, tz: opts.tz, minutes: opts.minutes }),
    { needsName: opts.needsName }
  );
}
