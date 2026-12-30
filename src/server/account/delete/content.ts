import "server-only";
import { prisma } from "@/src/lib/db";
import { detachScores } from "@/src/server/scoring/detach";
import { activityFileKeys, deleteFiles, reportFileKeys } from "./files";

const BATCH = 50;
type Opts = { backoffMs?: number };

/**
 * Entrenamientos con sus fotos. Primero el archivo y después la fila, que es la que sabe dónde está el
 * archivo. Si uno no se puede borrar, su fila queda (sin notas ni series) y el cron vuelve a probar.
 */
export async function purgeActivities(userId: string, opts: Opts = {}): Promise<{ pending: number }> {
  await detachScores(userId);
  let pending = 0;
  let after = "";
  for (;;) {
    const rows = await prisma.activity.findMany({
      where: { userId, id: { gt: after } },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, media: { select: { id: true, storageKey: true, url: true, thumbUrl: true } } },
    });
    if (rows.length === 0) return { pending };
    after = rows[rows.length - 1].id;

    const media = rows.flatMap((a) => a.media.map((m) => ({ id: m.id, activityId: a.id, keys: activityFileKeys(a.id, m) })));
    const failed = new Set(await deleteFiles(media.flatMap((m) => m.keys), opts));
    const stuckMedia = media.filter((m) => m.keys.some((k) => failed.has(k)));
    const stuck = [...new Set(stuckMedia.map((m) => m.activityId))];
    pending += stuck.length;

    await prisma.$transaction([
      prisma.activity.deleteMany({ where: { id: { in: rows.map((a) => a.id).filter((id) => !stuck.includes(id)) } } }),
      prisma.activityMedia.deleteMany({ where: { activityId: { in: stuck }, id: { notIn: stuckMedia.map((m) => m.id) } } }),
      prisma.activityExercise.deleteMany({ where: { activityId: { in: stuck } } }),
      prisma.activity.updateMany({ where: { id: { in: stuck } }, data: { notes: null, publicNote: null, customCategoryName: null, routineId: null } }),
    ]);
  }
}

/** Rutinas. Las copias de otros quedan, sin el nombre de quien la hizo. */
export async function purgeRoutines(userId: string): Promise<void> {
  const ids = (await prisma.routine.findMany({ where: { userId }, select: { id: true } })).map((r) => r.id);
  if (ids.length === 0) return;
  await prisma.$transaction([
    // Antes de borrar: después, `copiedFromRoutineId` queda en null y no hay cómo encontrarlas.
    prisma.routine.updateMany({ where: { copiedFromRoutineId: { in: ids } }, data: { copiedFromUserName: null } }),
    prisma.routine.deleteMany({ where: { id: { in: ids } } }),
  ]);
}

/** Ejercicios propios que nadie usa. Va después de borrar sus rutinas y entrenamientos. */
export async function purgeExercises(userId: string): Promise<void> {
  const unused = await prisma.exercise.findMany({
    where: { createdByUserId: userId, routines: { none: {} }, activities: { none: {} } },
    select: { id: true },
  });
  if (unused.length) await prisma.exercise.deleteMany({ where: { id: { in: unused.map((e) => e.id) } } });
}

/** Problemas que contó: se borra la foto y queda el texto, sin quién lo mandó. */
export async function purgeReports(userId: string, opts: Opts = {}): Promise<{ pending: number }> {
  const reports = await prisma.problemReport.findMany({ where: { userId }, select: { id: true, mediaKey: true } });
  let pending = 0;
  for (const r of reports) {
    const failed = await deleteFiles(reportFileKeys(userId, r.mediaKey), opts);
    if (failed.length) pending++;
    else await prisma.problemReport.update({ where: { id: r.id }, data: { userId: null, mediaKey: null } });
  }
  return { pending };
}

/** Todo el contenido, en orden. Se puede repetir: sigue por lo que haya quedado. */
export async function purgeContent(userId: string, opts: Opts = {}): Promise<{ pending: number }> {
  // Las reacciones que dio van acá y no al cerrar la cuenta: cuentan para premios de temporadas que recién se cierran.
  await prisma.reaction.deleteMany({ where: { userId } });
  const activities = await purgeActivities(userId, opts);
  await purgeRoutines(userId);
  await purgeExercises(userId);
  const reports = await purgeReports(userId, opts);
  return { pending: activities.pending + reports.pending };
}
