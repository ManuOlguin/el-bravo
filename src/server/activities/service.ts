import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { parseDrops } from "@/src/lib/sets";
import { zonedToUtc, localDateOf, localTimeOf } from "@/src/lib/time";
import { AuthError } from "@/src/server/auth/errors";
import { activityInputSchema, type ActivityInput } from "@/src/schemas/workout";
import { supersetNumbers } from "@/src/features/workout/superset";
import { resolveCustomCategoryName } from "./custom-name";
import { runActivityEffects, type ActivitySnapshot, type ActivityEffects } from "./effects";

/**
 * Único camino de escritura de actividades (§5.4). Valida con Zod, escribe en una transacción y,
 * DESPUÉS del commit, dispara `runActivityEffects` (puntos → insignias → notificaciones).
 * Errores: `AuthError("NOT_FOUND" | "FORBIDDEN")`, `ZodError` o errores de Prisma (FK inválida, etc.).
 */

type Tx = Prisma.TransactionClient;
const snapshotSelect = {
  id: true,
  userId: true,
  activityCategoryId: true,
  customCategoryName: true,
  startedAt: true,
  durationMinutes: true,
} as const;

async function userTz(userId: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } })).timezone;
}

/** La rutina con la que se guarda. Si ya se borró, el entrenamiento se guarda sin ella: es lo que habría quedado si se borraba después. */
async function ownRoutineId(tx: Tx, userId: string, routineId: string | null | undefined): Promise<string | null> {
  if (!routineId) return null;
  const r = await tx.routine.findUnique({ where: { id: routineId }, select: { userId: true } });
  if (!r) return null;
  if (r.userId !== userId) throw new AuthError("FORBIDDEN");
  return routineId;
}

/** Ejercicios y series de la rutina a los que se puede enlazar este entrenamiento. */
async function routineLinks(tx: Tx, routineId: string | null | undefined) {
  const rows = routineId
    ? await tx.routineExercise.findMany({ where: { routineId }, select: { id: true, exerciseId: true, sets: { select: { id: true } } } })
    : [];
  return new Map(rows.map((r) => [r.id, { exerciseId: r.exerciseId, setIds: new Set(r.sets.map((s) => s.id)) }]));
}

async function writeExercises(tx: Tx, activityId: string, { exercises, routineId }: Pick<ActivityInput, "exercises" | "routineId">) {
  const links = await routineLinks(tx, exercises.some((e) => e.routineExerciseId) ? routineId : null);
  const groups = supersetNumbers(exercises.map((e) => ({ superset: e.supersetGroup ? { group: e.supersetGroup, restSeconds: 0 } : null })));
  for (const [position, ex] of exercises.entries()) {
    // Un enlace que no es de esta rutina, o de otro ejercicio, se guarda vacío: solo se pierde el historial de esa serie.
    const found = ex.routineExerciseId ? links.get(ex.routineExerciseId) : undefined;
    const link = found?.exerciseId === ex.exerciseId ? found : undefined;
    await tx.activityExercise.create({
      data: {
        activityId,
        exerciseId: ex.exerciseId,
        position,
        supersetGroup: groups[position],
        notes: ex.notes ?? null,
        routineExerciseId: link ? ex.routineExerciseId : null,
        sets: {
          create: ex.sets.map((s, i) => ({
            position: i,
            kind: s.kind,
            reps: s.reps,
            durationSeconds: s.durationSeconds,
            weightKg: s.weightKg,
            drops: s.kind === "drop" && s.drops?.length ? s.drops : undefined, // undefined = NULL en la base
            restSeconds: s.restSeconds,
            completed: s.completed,
            routineSetId: s.routineSetId && link?.setIds.has(s.routineSetId) ? s.routineSetId : null,
          })),
        },
      },
    });
  }
}

async function findByRequestId(userId: string, clientRequestId: string) {
  const existing = await prisma.activity.findUnique({
    where: { clientRequestId },
    select: { id: true, userId: true },
  });
  if (existing && existing.userId !== userId) throw new AuthError("FORBIDDEN");
  return existing;
}

function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export async function createActivity(
  userId: string,
  raw: ActivityInput
): Promise<{ activityId: string; effects: ActivityEffects }> {
  const input = activityInputSchema.parse(raw);
  // Idempotencia: un reintento con el mismo clientRequestId devuelve la actividad ya creada.
  const existing = await findByRequestId(userId, input.clientRequestId);
  if (existing) return { activityId: existing.id, effects: { scoring: [], badges: [] } };

  const startedAt = zonedToUtc(input.localDate, input.localTime, await userTz(userId));
  let after: ActivitySnapshot;
  try {
    after = await prisma.$transaction(async (tx) => {
      const routineId = await ownRoutineId(tx, userId, input.routineId);
      const customCategoryName = await resolveCustomCategoryName(tx, input.activityCategoryId, input.customCategoryName);
      const a = await tx.activity.create({
        data: {
          userId,
          activityCategoryId: input.activityCategoryId,
          customCategoryName,
          routineId,
          startedAt,
          durationMinutes: input.durationMinutes,
          notes: input.notes ?? null,
          publicNote: input.publicNote ?? null,
          clientRequestId: input.clientRequestId,
        },
        select: snapshotSelect,
      });
      await writeExercises(tx, a.id, { ...input, routineId });
      return a;
    });
  } catch (e) {
    // Doble envío concurrente: el otro request ganó la carrera por el clientRequestId.
    if (isUniqueViolation(e)) {
      const winner = await findByRequestId(userId, input.clientRequestId);
      if (winner) return { activityId: winner.id, effects: { scoring: [], badges: [] } };
    }
    throw e;
  }
  const effects = await runActivityEffects({ userId, before: null, after });
  return { activityId: after.id, effects };
}

async function loadOwned(userId: string, activityId: string): Promise<ActivitySnapshot> {
  const a = await prisma.activity.findUnique({ where: { id: activityId }, select: snapshotSelect });
  if (!a || a.userId !== userId) throw new AuthError("NOT_FOUND");
  return a;
}

/** Reemplaza todos los campos y los ejercicios/series. Una nota que no viene (`undefined`) queda como estaba; `null` la borra. El clientRequestId original no cambia. */
export async function updateActivity(
  userId: string,
  activityId: string,
  raw: ActivityInput
): Promise<{ effects: ActivityEffects }> {
  const input = activityInputSchema.parse(raw);
  const before = await loadOwned(userId, activityId);
  const startedAt = zonedToUtc(input.localDate, input.localTime, await userTz(userId));
  const after = await prisma.$transaction(async (tx) => {
    const routineId = await ownRoutineId(tx, userId, input.routineId);
    const customCategoryName = await resolveCustomCategoryName(tx, input.activityCategoryId, input.customCategoryName);
    await tx.activityExercise.deleteMany({ where: { activityId } });
    const a = await tx.activity.update({
      where: { id: activityId },
      data: {
        activityCategoryId: input.activityCategoryId,
        customCategoryName,
        routineId,
        startedAt,
        durationMinutes: input.durationMinutes,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.publicNote !== undefined ? { publicNote: input.publicNote } : {}),
      },
      select: snapshotSelect,
    });
    await writeExercises(tx, activityId, { ...input, routineId });
    return a;
  });
  return { effects: await runActivityEffects({ userId, before, after }) };
}

/** Borrado duro (D7): los hijos (ejercicios, series, medios, puntos, reacciones) caen por cascade. */
export async function deleteActivity(userId: string, activityId: string): Promise<{ effects: ActivityEffects }> {
  const before = await loadOwned(userId, activityId);
  await (await import("@/src/server/media")).deleteActivityObjects(activityId); // W1-5: fotos del bucket
  await prisma.activity.delete({ where: { id: activityId } });
  return { effects: await runActivityEffects({ userId, before, after: null }) };
}

/** Datos para precargar el formulario de edición, con fecha y hora en la zona del usuario. */
export async function getActivityForEdit(userId: string, activityId: string): Promise<ActivityInput & { id: string }> {
  const a = await prisma.activity.findUnique({
    where: { id: activityId },
    include: { exercises: { orderBy: { position: "asc" }, include: { sets: { orderBy: { position: "asc" } } } } },
  });
  if (!a || a.userId !== userId) throw new AuthError("NOT_FOUND");
  const tz = await userTz(userId);
  return {
    id: a.id,
    clientRequestId: `edit-${a.id}`,
    activityCategoryId: a.activityCategoryId,
    customCategoryName: a.customCategoryName,
    routineId: a.routineId,
    localDate: localDateOf(a.startedAt, tz),
    localTime: localTimeOf(a.startedAt, tz),
    durationMinutes: a.durationMinutes,
    notes: a.notes,
    publicNote: a.publicNote,
    exercises: a.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      supersetGroup: e.supersetGroup,
      notes: e.notes,
      routineExerciseId: e.routineExerciseId,
      sets: e.sets.map((s) => ({
        kind: s.kind,
        reps: s.reps,
        durationSeconds: s.durationSeconds,
        weightKg: s.weightKg,
        drops: parseDrops(s.drops),
        restSeconds: s.restSeconds,
        completed: s.completed,
        routineSetId: s.routineSetId,
      })),
    })),
  };
}
