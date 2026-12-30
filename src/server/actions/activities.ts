"use server";
/**
 * Server Actions de entrenamientos (W2-1 Task 2, roadmap D10).
 * Toda escritura pasa por `src/server/activities/service.ts`, que dispara puntos → insignias → notificaciones.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applyWorkoutToRoutine, type WorkoutRoutineChanges } from "@/src/features/workout/server/routine-changes";
import { visibleScoringEffects } from "@/src/server/seasons/visibility";
import { prisma } from "@/src/lib/db";
import { requireUser } from "@/src/server/auth/dal";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { activityInputSchema, workoutNotesSchema, type ActivityInput, type WorkoutNotesInput } from "@/src/schemas/workout";
import { CUSTOM_NAME_REQUIRED, CustomNameRequiredError } from "@/src/server/activities/custom-name";
import { saveWorkoutNotes } from "@/src/server/activities/notes";
import { createActivity, deleteActivity, updateActivity } from "@/src/server/activities/service";
import type { ActivityEffects } from "@/src/server/activities/effects";
import {
  currentScoringEffects,
  getLastPerformance,
  listActivityCategoriesForUser,
  sharedDaySeasonIds,
  type CategoryOption,
  type PreviousSet,
} from "@/src/features/workout/server/queries";
import { getRoutineSetHistory } from "@/src/features/workout/server/history";
import { getWorkoutCelebration } from "@/src/features/workout/server/celebration";
import type { Celebration, SetHistoryEntry } from "@/src/features/workout/types";

const idSchema = z.string().min(1).max(64);

function revalidateAfter(effects: ActivityEffects, activityId?: string) {
  revalidatePath("/home");
  revalidatePath("/profile");
  revalidatePath("/routines");
  revalidatePath("/stats");
  if (activityId) revalidatePath(`/workout/${activityId}`);
  for (const groupId of new Set(effects.scoring.map((s) => s.groupId))) revalidatePath(`/group/${groupId}`);
}

/** La rutina que mandó el teléfono se borró: se guardó sin ella, y hay que decirlo. */
async function lostRoutine(activityId: string, input: ActivityInput): Promise<boolean> {
  if (!input.routineId) return false;
  const saved = await prisma.activity.findUnique({ where: { id: activityId }, select: { routineId: true } });
  return saved?.routineId === null;
}

/** Prisma P2003: la categoría o algún ejercicio ya no existe. */
function isForeignKeyError(e: unknown) {
  return (e as { code?: unknown } | null)?.code === "P2003";
}
const STALE_DATA = "Algún dato del entrenamiento ya no existe (tipo de actividad o ejercicio). Recargá y probá de nuevo.";

/**
 * Crea un entrenamiento. Idempotente por `clientRequestId`: un reintento devuelve el mismo `activityId`
 * (`replayed: true`) con los puntos actuales de esa actividad.
 */
export async function createActivityAction(
  input: ActivityInput
): Promise<
  ActionResult<{ activityId: string; effects: ActivityEffects; replayed: boolean; sharedDaySeasonIds: string[]; celebration: Celebration | null; routineGone: boolean }>
> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseInput(activityInputSchema, input);
    if (!parsed.ok) return parsed.result;
    const existed = await prisma.activity.findUnique({ where: { clientRequestId: parsed.data.clientRequestId }, select: { userId: true } });
    try {
      const { activityId, effects } = await createActivity(user.id, parsed.data);
      const replayed = !!existed;
      const finalEffects = replayed ? { scoring: await currentScoringEffects(user.id, activityId), badges: [] } : effects;
      revalidateAfter(finalEffects, activityId);
      const seen = { ...finalEffects, scoring: await visibleScoringEffects(finalEffects.scoring) };
      const shared = finalEffects.scoring.length ? await sharedDaySeasonIds(activityId) : [];
      // El festejo es un extra: si falla, el entrenamiento ya está guardado y se muestra el resumen simple.
      const celebration = replayed
        ? null
        : await getWorkoutCelebration(user.id, activityId, seen.scoring).catch((e) => {
            console.error("getWorkoutCelebration", e);
            return null;
          });
      return ok(
        { activityId, effects: seen, replayed, sharedDaySeasonIds: shared, celebration, routineGone: await lostRoutine(activityId, parsed.data) },
        replayed ? "Ya estaba guardado" : "Entrenamiento guardado"
      );
    } catch (e) {
      if (isForeignKeyError(e)) return fail(STALE_DATA);
      if (e instanceof CustomNameRequiredError) return fail(CUSTOM_NAME_REQUIRED, { customCategoryName: [CUSTOM_NAME_REQUIRED] });
      throw e;
    }
  });
}

export async function updateActivityAction(
  activityId: string,
  input: ActivityInput
): Promise<ActionResult<{ effects: ActivityEffects; sharedDaySeasonIds: string[]; routineGone: boolean }>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(activityId);
    if (!id.success) return fail("No encontramos ese entrenamiento.");
    const parsed = parseInput(activityInputSchema, input);
    if (!parsed.ok) return parsed.result;
    try {
      const { effects } = await updateActivity(user.id, id.data, parsed.data);
      revalidateAfter(effects, id.data);
      const shared = effects.scoring.length ? await sharedDaySeasonIds(id.data) : [];
      return ok({ effects: { ...effects, scoring: await visibleScoringEffects(effects.scoring) }, sharedDaySeasonIds: shared, routineGone: await lostRoutine(id.data, parsed.data) }, "Entrenamiento actualizado");
    } catch (e) {
      if (isForeignKeyError(e)) return fail(STALE_DATA);
      if (e instanceof CustomNameRequiredError) return fail(CUSTOM_NAME_REQUIRED, { customCategoryName: [CUSTOM_NAME_REQUIRED] });
      throw e;
    }
  });
}

export async function deleteActivityAction(activityId: string): Promise<ActionResult<{ effects: ActivityEffects }>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(activityId);
    if (!id.success) return fail("No encontramos ese entrenamiento.");
    const { effects } = await deleteActivity(user.id, id.data);
    revalidateAfter(effects, id.data);
    return ok({ effects: { ...effects, scoring: await visibleScoringEffects(effects.scoring) } }, "Entrenamiento borrado");
  });
}

export async function listActivityCategoriesAction(): Promise<ActionResult<CategoryOption[]>> {
  return runAction(async () => {
    const user = await requireUser();
    return ok(await listActivityCategoriesForUser(user.id));
  });
}

/** Columna "Anterior": series de la última vez que el usuario hizo cada ejercicio. */
export async function getLastPerformanceAction(
  exerciseIds: string[],
  excludeActivityId?: string | null
): Promise<ActionResult<Record<string, PreviousSet[]>>> {
  return runAction(async () => {
    const user = await requireUser();
    const ids = z.array(idSchema).max(40).safeParse(exerciseIds);
    if (!ids.success) return fail("Datos inválidos");
    const exclude = excludeActivityId ? idSchema.safeParse(excludeActivityId) : null;
    return ok(await getLastPerformance(user.id, ids.data, exclude?.success ? exclude.data : null));
  });
}

/** Botón de historial de una serie de la rutina. */
export async function getRoutineSetHistoryAction(routineSetId: string): Promise<ActionResult<SetHistoryEntry[]>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineSetId);
    if (!id.success) return fail("Datos inválidos");
    return ok(await getRoutineSetHistory(user.id, id.data));
  });
}

/**
 * "Guardar en la rutina": lo que cambió en este entrenamiento pasa a la rutina. Lo que no se hizo queda como estaba. `mark`: la
 * huella de los cambios que se vieron; si ya no son esos, no guarda y devuelve los de ahora (`saved: false`).
 */
export async function applyWorkoutToRoutineAction(activityId: string, mark: string): Promise<ActionResult<WorkoutRoutineChanges & { saved: boolean }>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(activityId);
    const seen = z.string().max(64).safeParse(mark);
    if (!id.success || !seen.success) return fail("No encontramos ese entrenamiento.");
    const result = await applyWorkoutToRoutine(user.id, id.data, seen.data);
    if (!result.saved) return ok(result);
    revalidatePath("/routines");
    revalidatePath(`/routines/${result.routineId}`);
    revalidatePath("/home");
    return ok(result, "Guardado en la rutina");
  });
}

/** Las notas de un entrenamiento ya guardado: la que ven los amigos y la que es solo para vos. */
export async function saveWorkoutNotesAction(activityId: string, input: WorkoutNotesInput): Promise<ActionResult<{ publicNote: string | null; privateNote: string | null }>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = parseInput(idSchema, activityId);
    if (!id.ok) return id.result;
    const notes = parseInput(workoutNotesSchema, input);
    if (!notes.ok) return notes.result;
    await saveWorkoutNotes(user.id, id.data, notes.data);
    // La pública se ve en el entrenamiento, en "Tus amigos" y en la actividad de los grupos (que se pide en cada visita).
    revalidatePath(`/workout/${id.data}`);
    revalidatePath("/home");
    revalidatePath("/profile");
    return ok(notes.data);
  });
}
