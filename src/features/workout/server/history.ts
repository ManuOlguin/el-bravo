import "server-only";
import { prisma } from "@/src/lib/db";
import { parseDrops } from "@/src/lib/sets";
import { localDateOf } from "@/src/lib/time";
import type { NotesLog, SetHistoryEntry } from "../types";

const HISTORY_LIMIT = 20;
/** Tope de notas por rutina: unos dos años entrenándola dos veces por semana. */
const NOTES_LIMIT = 300;

/** Las últimas veces que el usuario hizo ESA serie de ESA rutina, la más nueva primero. */
export async function getRoutineSetHistory(userId: string, routineSetId: string, limit = HISTORY_LIMIT): Promise<SetHistoryEntry[]> {
  const rows = await prisma.activitySet.findMany({
    where: { routineSetId, completed: true, activityExercise: { activity: { userId } } },
    orderBy: { activityExercise: { activity: { startedAt: "desc" } } },
    take: limit,
    select: {
      kind: true, reps: true, durationSeconds: true, weightKg: true, drops: true,
      activityExercise: { select: { activity: { select: { id: true, startedAt: true, user: { select: { timezone: true } } } } } },
    },
  });
  return rows.map(({ activityExercise: { activity }, drops, ...s }) => ({
    ...s,
    drops: parseDrops(drops),
    activityId: activity.id,
    localDate: localDateOf(activity.startedAt, activity.user.timezone),
  }));
}

/** Notas de cada entrenamiento, por ejercicio de la rutina. Omite las iguales a la nota base: antes se copiaba en cada entrenamiento. */
export async function getRoutineNotesLog(userId: string, routineId: string): Promise<NotesLog> {
  const [rows, base] = await Promise.all([
    prisma.activityExercise.findMany({
      where: { routineExerciseId: { not: null }, notes: { not: null }, activity: { userId, routineId } },
      orderBy: { activity: { startedAt: "desc" } },
      take: NOTES_LIMIT,
      select: { routineExerciseId: true, notes: true, activity: { select: { id: true, startedAt: true, user: { select: { timezone: true } } } } },
    }),
    prisma.routineExercise.findMany({ where: { routineId, routine: { userId } }, select: { id: true, notes: true } }),
  ]);
  const baseNotes = new Map(base.map((b) => [b.id, b.notes?.trim() ?? null]));
  const log: NotesLog = {};
  for (const r of rows) {
    const id = r.routineExerciseId!;
    const note = r.notes!.trim();
    if (!note || !baseNotes.has(id) || note === baseNotes.get(id)) continue;
    (log[id] ??= []).push({ activityId: r.activity.id, localDate: localDateOf(r.activity.startedAt, r.activity.user.timezone), note });
  }
  return log;
}
