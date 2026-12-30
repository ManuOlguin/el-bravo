import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { parseDrops, setVolumeKg } from "@/src/lib/sets";
import { addDays, localDateOf, zonedToUtc } from "@/src/lib/time";
import type { MuscleWeight } from "@/src/components/game";
import { musclesOfRoutine, routineMusclesSelect } from "@/src/server/routines/muscles";
import { categoryLabel } from "@/src/server/activities/category-label";
import { getActivityPoints } from "@/src/server/scoring/queries";

/** Ítem del historial del DUEÑO (incluye todo lo propio; nunca se usa para perfiles ajenos). */
export type HistoryItem = {
  id: string;
  startedAt: Date;
  categoryName: string;
  /** Para el dibujo de la actividad. */
  categorySlug: string;
  /** La rutina de la que salió, con lo que pide su portada. `null` si fue sin rutina o si se borró. */
  routine: { id: string; name: string; muscles: MuscleWeight[] } | null;
  durationMinutes: number;
  sets: number;
  volumeKg: number;
  thumbUrl: string | null;
  /** Puntos de temporada que sumó (una entrada por temporada en la que contó). */
  points: { seasonId: string; seasonName: string; points: number }[];
};

/** Cursor opaco "<startedAt ISO>|<id>" (mismo formato que el feed). */
function encodeCursor(r: { startedAt: Date; id: string }) {
  return `${r.startedAt.toISOString()}|${r.id}`;
}
function decodeCursor(cursor: string | null | undefined): { startedAt: Date; id: string } | null {
  if (!cursor) return null;
  const i = cursor.indexOf("|");
  if (i < 0) return null;
  const startedAt = new Date(cursor.slice(0, i));
  const id = cursor.slice(i + 1);
  return Number.isNaN(startedAt.getTime()) || !id ? null : { startedAt, id };
}

const historySelect = {
  id: true,
  startedAt: true,
  durationMinutes: true,
  customCategoryName: true,
  activityCategory: { select: { name: true, slug: true } },
  routine: {
    select: {
      id: true,
      name: true,
      exercises: { select: routineMusclesSelect },
    },
  },
  media: { where: { status: "ready" }, orderBy: [{ position: "asc" }, { uploadedAt: "asc" }], take: 1, select: { url: true, thumbUrl: true } },
  exercises: { select: { sets: { where: { completed: true }, select: { reps: true, weightKg: true, drops: true } } } },
} satisfies Prisma.ActivitySelect;

async function toItems(rows: Prisma.ActivityGetPayload<{ select: typeof historySelect }>[]): Promise<HistoryItem[]> {
  const pointsById = await getActivityPoints(rows.map((r) => r.id));
  const seasonIds = [...new Set([...pointsById.values()].flat().map((p) => p.seasonId))];
  const seasons = seasonIds.length ? await prisma.season.findMany({ where: { id: { in: seasonIds } }, select: { id: true, name: true } }) : [];
  const seasonName = new Map(seasons.map((s) => [s.id, s.name]));

  return rows.map((r) => {
    const sets = r.exercises.flatMap((e) => e.sets);
    return {
      id: r.id,
      startedAt: r.startedAt,
      categoryName: categoryLabel(r),
      categorySlug: r.activityCategory.slug,
      routine: r.routine && { id: r.routine.id, name: r.routine.name, muscles: musclesOfRoutine(r.routine.exercises) },
      durationMinutes: r.durationMinutes,
      sets: sets.length,
      volumeKg: Math.round(sets.reduce((acc, s) => acc + setVolumeKg({ ...s, drops: parseDrops(s.drops) }), 0) * 10) / 10,
      thumbUrl: r.media[0] ? (r.media[0].thumbUrl ?? r.media[0].url) : null,
      points: (pointsById.get(r.id) ?? []).map((p) => ({ seasonId: p.seasonId, seasonName: seasonName.get(p.seasonId) ?? "Temporada", points: p.points })),
    };
  });
}

/** Historial paginado de entrenamientos de `userId`, del más nuevo al más viejo, con series, volumen y puntos. */
export async function getWorkoutHistory(
  userId: string,
  opts: { cursor?: string | null; limit?: number } = {}
): Promise<{ items: HistoryItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const c = decodeCursor(opts.cursor);
  const rows = await prisma.activity.findMany({
    where: { userId, ...(c ? { OR: [{ startedAt: { lt: c.startedAt } }, { startedAt: c.startedAt, id: { lt: c.id } }] } : {}) },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: historySelect,
  });
  const page = rows.slice(0, limit);
  return {
    items: await toItems(page),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
  };
}

const HOUR_MS = 3_600_000;

/**
 * Los entrenamientos de `userId` de un mes ("AAAA-MM"), del más nuevo al más viejo, con la misma regla que marca el calendario:
 * la fecha local de `startedAt`. La consulta trae horas de más a los costados y decide `localDateOf`: donde cambia la hora, las
 * 00:00 pueden no existir.
 */
export async function getWorkoutsOfMonth(userId: string, month: string, tz: string): Promise<HistoryItem[]> {
  const first = `${month}-01`;
  const next = `${addDays(first, 31).slice(0, 7)}-01`;
  const from = new Date(zonedToUtc(first, "00:00", tz).getTime() - 2 * HOUR_MS);
  const to = new Date(zonedToUtc(next, "00:00", tz).getTime() + 2 * HOUR_MS);
  const rows = await prisma.activity.findMany({
    where: { userId, startedAt: { gte: from, lt: to } },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    select: historySelect,
  });
  return toItems(rows.filter((r) => localDateOf(r.startedAt, tz).slice(0, 7) === month));
}
