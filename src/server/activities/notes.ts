import "server-only";
import { prisma } from "@/src/lib/db";
import { workoutNotesSchema, type WorkoutNotesInput } from "@/src/schemas/workout";
import { AuthError } from "@/src/server/auth/errors";

/**
 * Cambia las dos notas de un entrenamiento propio y nada más: no pasa por los puntos ni por las insignias,
 * que no dependen de lo que se escribe.
 */
export async function saveWorkoutNotes(userId: string, activityId: string, raw: WorkoutNotesInput): Promise<void> {
  const input = workoutNotesSchema.parse(raw);
  const { count } = await prisma.activity.updateMany({ where: { id: activityId, userId }, data: { publicNote: input.publicNote, notes: input.privateNote } });
  if (count === 0) throw new AuthError("NOT_FOUND");
}

