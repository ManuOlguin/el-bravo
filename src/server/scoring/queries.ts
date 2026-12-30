/** Lecturas del resultado del motor (tablas `SeasonStanding` y `ScoreEntry`). */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import type { StandingRow } from "./types";

export type { StandingState } from "./types";

async function loadStandings(
  where: Prisma.SeasonStandingWhereInput,
  orderBy: Prisma.SeasonStandingOrderByWithRelationInput[]
): Promise<StandingRow[]> {
  const rows = await prisma.seasonStanding.findMany({
    where,
    orderBy,
    include: { user: { select: { name: true, photoUrl: true, deletedAt: true } } },
  });
  return rows.map((r) => ({
    userId: r.userId,
    name: r.user.name,
    photoUrl: r.user.photoUrl,
    rank: r.rank,
    points: r.points,
    daysTrained: r.daysTrained,
    activities: r.activities,
    weeksGoalMet: r.weeksGoalMet,
    currentStreak: r.currentStreak,
    bestStreak: r.bestStreak,
    minutes: r.minutes,
    state: r.state,
    deletedAt: r.user.deletedAt,
  }));
}

/** Solo quienes compiten, ordenados por puesto. Lo usa todo lo que no es la tabla de la temporada. */
export function getSeasonStandings(seasonId: string): Promise<StandingRow[]> {
  return loadStandings({ seasonId, state: "active" }, [{ rank: "asc" }, { userId: "asc" }]);
}

/** Quienes se fueron (primero) o fueron descalificados, por puntos. Su `rank` no se muestra. */
export function getInactiveStandings(seasonId: string): Promise<StandingRow[]> {
  // El enum ordena como está declarado: active, left, disqualified.
  return loadStandings({ seasonId, state: { not: "active" } }, [{ state: "asc" }, { points: "desc" }, { userId: "asc" }]);
}

/** Saca las líneas de quien fue descalificado en esa temporada. Sus líneas quedan guardadas, para poder revertir. */
export async function withoutDisqualified<T extends { seasonId: string; userId: string }>(rows: T[]): Promise<T[]> {
  if (!rows.length) return rows;
  const out = await prisma.seasonMember.findMany({
    where: { disqualifiedAt: { not: null }, seasonId: { in: [...new Set(rows.map((r) => r.seasonId))] }, userId: { in: [...new Set(rows.map((r) => r.userId))] } },
    select: { seasonId: true, userId: true },
  });
  const keys = new Set(out.map((m) => `${m.seasonId}|${m.userId}`));
  return rows.filter((r) => !keys.has(`${r.seasonId}|${r.userId}`));
}

/** Puntos de cada actividad por temporada (kind `workout`). Sin temporada, o de un descalificado, no aparece. */
export async function getActivityPoints(
  activityIds: string[]
): Promise<Map<string, { seasonId: string; points: number; reason: string | null }[]>> {
  const out = new Map<string, { seasonId: string; points: number; reason: string | null }[]>();
  if (!activityIds.length) return out;
  const rows = await prisma.scoreEntry.findMany({
    where: { activityId: { in: activityIds }, kind: "workout" },
    select: { activityId: true, seasonId: true, userId: true, points: true, reason: true },
    orderBy: [{ seasonId: "asc" }],
  });
  for (const r of await withoutDisqualified(rows)) {
    if (!r.activityId) continue;
    const list = out.get(r.activityId) ?? [];
    list.push({ seasonId: r.seasonId, points: r.points, reason: r.reason });
    out.set(r.activityId, list);
  }
  return out;
}
