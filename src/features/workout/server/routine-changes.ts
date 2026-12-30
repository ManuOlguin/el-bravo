import "server-only";
import { createHash } from "node:crypto";
import { getActivityForEdit } from "@/src/server/activities/service";
import { AuthError } from "@/src/server/auth/errors";
import { getRoutineForEditor, updateRoutine } from "@/src/server/routines/service";
import { mergeWorkoutIntoRoutine, type RoutineChange } from "../routine-changes";
import { getExerciseSummaries } from "./queries";

export type WorkoutRoutineChanges = { routineId: string; routineName: string; changes: RoutineChange[]; /** Huella de `changes`: al guardar dice cuáles se vieron. */ mark: string };

const markOf = (changes: RoutineChange[]) => createHash("sha256").update(JSON.stringify(changes)).digest("hex");

/** `AuthError("NOT_FOUND")` si el entrenamiento no es de esta persona, o si no salió de una rutina suya que todavía existe. */
async function compare(userId: string, activityId: string) {
  const activity = await getActivityForEdit(userId, activityId);
  if (!activity.routineId) throw new AuthError("NOT_FOUND");
  const routine = await getRoutineForEditor(userId, activity.routineId);
  const names = await getExerciseSummaries(activity.exercises.map((e) => e.exerciseId));
  const done = activity.exercises.map((e) => ({ ...e, exerciseName: names.get(e.exerciseId)?.name ?? "Ejercicio" }));
  return { routine, ...mergeWorkoutIntoRoutine(routine, done) };
}

/** Qué cambiaría en la rutina. `null` si no hay rutina para comparar. */
export async function getWorkoutRoutineChanges(userId: string, activityId: string): Promise<WorkoutRoutineChanges | null> {
  try {
    const { routine, changes } = await compare(userId, activityId);
    return { routineId: routine.id, routineName: routine.name, changes, mark: markOf(changes) };
  } catch (e) {
    if (e instanceof AuthError) return null;
    throw e;
  }
}

/**
 * Guarda en la rutina lo que cambió en el entrenamiento. Lo que no se hizo queda como estaba. `seen`: la huella de lo que
 * se mostró. Si la rutina cambió en el medio y los cambios ya no son esos, no escribe nada y devuelve los de ahora.
 */
export async function applyWorkoutToRoutine(userId: string, activityId: string, seen: string): Promise<WorkoutRoutineChanges & { saved: boolean }> {
  const { routine, changes, next } = await compare(userId, activityId);
  const mark = markOf(changes);
  const saved = mark === seen;
  if (saved && changes.length > 0) await updateRoutine(userId, routine.id, next);
  return { routineId: routine.id, routineName: routine.name, changes, mark, saved };
}
