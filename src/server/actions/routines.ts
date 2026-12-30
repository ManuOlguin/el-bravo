"use server";
/** Server Actions de rutinas (W2-1 Task 2, roadmap D10). Solo el dueño puede ver, editar o borrar. */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { saveWorkoutAsRoutine } from "@/src/features/workout/server/save-as-routine";
import { requireUser } from "@/src/server/auth/dal";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import {
  routineInputSchema,
  routinesBatchSchema,
  routineVisibilitySchema,
  type RoutineForEditor,
  type RoutineInput,
  type RoutineVisibility,
} from "@/src/schemas/routine";
import {
  RoutineError,
  copyRoutine,
  createRoutine,
  createRoutines,
  deleteRoutine,
  getRoutineForEditor,
  setRoutineVisibility,
  updateRoutine,
} from "@/src/server/routines/service";
import { routineShareUrl } from "@/src/server/routines/share-url";

const idSchema = z.string().min(1).max(64);
const NOT_FOUND = "No encontramos esa rutina.";

function revalidateRoutines(routineId?: string) {
  revalidatePath("/routines");
  revalidatePath("/home");
  revalidatePath("/profile");
  if (routineId) {
    revalidatePath(`/routines/${routineId}`);
    revalidatePath(`/routines/${routineId}/edit`);
  }
}

/** Traduce `RoutineError` (regla de negocio) a `fail(message)`; el resto lo maneja `runAction`. */
async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  return runAction(async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof RoutineError) return fail(e.message);
      throw e;
    }
  });
}

export async function createRoutineAction(input: RoutineInput): Promise<ActionResult<{ routineId: string }>> {
  return guard(async () => {
    const user = await requireUser();
    const parsed = parseInput(routineInputSchema, input);
    if (!parsed.ok) return parsed.result;
    const { routineId } = await createRoutine(user.id, parsed.data);
    revalidateRoutines();
    return ok({ routineId }, "Rutina creada");
  });
}

/** "Guardar como rutina": lo que se armó sobre la marcha en un entrenamiento sin rutina. */
export async function saveWorkoutAsRoutineAction(activityId: string, name: string): Promise<ActionResult<{ routineId: string; name: string }>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(activityId);
    if (!id.success) return fail("No encontramos ese entrenamiento.");
    const parsed = parseInput(routineInputSchema.shape.name, name);
    if (!parsed.ok) return parsed.result;
    const { routineId } = await saveWorkoutAsRoutine(user.id, id.data, parsed.data);
    revalidateRoutines();
    return ok({ routineId, name: parsed.data }, "Rutina creada");
  });
}

/** "Crear N rutinas" de una importación con varias (fase 3b). Todas privadas, en una transacción. */
export async function createRoutinesAction(inputs: RoutineInput[]): Promise<ActionResult<{ routineIds: string[] }>> {
  return guard(async () => {
    const user = await requireUser();
    const parsed = parseInput(routinesBatchSchema, inputs);
    if (!parsed.ok) return parsed.result;
    const { routineIds } = await createRoutines(user.id, parsed.data);
    revalidateRoutines();
    return ok({ routineIds }, routineIds.length === 1 ? "Rutina creada" : `${routineIds.length} rutinas creadas`);
  });
}

export async function updateRoutineAction(routineId: string, input: RoutineInput): Promise<ActionResult<void>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineId);
    if (!id.success) return fail(NOT_FOUND);
    const parsed = parseInput(routineInputSchema, input);
    if (!parsed.ok) return parsed.result;
    await updateRoutine(user.id, id.data, parsed.data);
    revalidateRoutines(id.data);
    return ok(undefined, "Rutina actualizada");
  });
}

export async function deleteRoutineAction(routineId: string): Promise<ActionResult<void>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineId);
    if (!id.success) return fail(NOT_FOUND);
    await deleteRoutine(user.id, id.data);
    revalidateRoutines(id.data);
    return ok(undefined, "Rutina borrada");
  });
}

/** "Hacer pública" / "Hacer privada". Devuelve el link para sumarlo al texto de compartir. */
export async function setRoutineVisibilityAction(routineId: string, visibility: RoutineVisibility): Promise<ActionResult<{ shareUrl: string | null }>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineId);
    const v = routineVisibilitySchema.safeParse(visibility);
    if (!id.success || !v.success) return fail(NOT_FOUND);
    await setRoutineVisibility(user.id, id.data, v.data);
    revalidateRoutines(id.data);
    return ok({ shareUrl: v.data === "public" ? routineShareUrl(id.data) : null });
  });
}

/** "Copiar a mis rutinas" (pública de otro) o "Duplicar" (propia). La privada de otro → "No encontramos…". */
export async function copyRoutineAction(routineId: string): Promise<ActionResult<{ routineId: string }>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineId);
    if (!id.success) return fail(NOT_FOUND);
    const { routineId: copyId, own } = await copyRoutine(user.id, id.data);
    revalidateRoutines();
    return ok({ routineId: copyId }, own ? "Rutina duplicada" : "Listo: la rutina ya está en tus rutinas");
  });
}

/** Para el atajo "Desde una rutina" de /workout/new (carga la rutina en el editor). */
export async function getRoutineForEditorAction(routineId: string): Promise<ActionResult<RoutineForEditor>> {
  return guard(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineId);
    if (!id.success) return fail(NOT_FOUND);
    return ok(await getRoutineForEditor(user.id, id.data));
  });
}
