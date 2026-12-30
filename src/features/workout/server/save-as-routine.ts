import "server-only";
import { getActivityForEdit } from "@/src/server/activities/service";
import { createRoutine, RoutineError } from "@/src/server/routines/service";
import { routineFromWorkout } from "../routine-changes";

/**
 * Se ofrece guardar como rutina lo que se armó sobre la marcha. Los enlaces a la rutina quedan aunque la rutina se borre:
 * así se sabe que había salido de una.
 */
export const canBecomeRoutine = (a: { routineId?: string | null; exercises: { routineExerciseId?: string | null }[] }) =>
  !a.routineId && a.exercises.length > 0 && a.exercises.every((e) => !e.routineExerciseId);

/** Rutina nueva y privada con lo que se hizo. El entrenamiento no cambia. `AuthError("NOT_FOUND")` si no es de esta persona. */
export async function saveWorkoutAsRoutine(userId: string, activityId: string, name: string): Promise<{ routineId: string }> {
  const activity = await getActivityForEdit(userId, activityId);
  if (!canBecomeRoutine(activity)) throw new RoutineError("Este entrenamiento no se puede guardar como rutina.");
  return createRoutine(userId, routineFromWorkout(name, activity.exercises));
}
