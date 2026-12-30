// Sin "server-only": lo usan los scripts con tsx.
/** Lo que hace falta leer para calcular las insignias de una persona, según de dónde salga cada una. */
import { prisma } from "@/src/lib/db";
import { parseDrops, setVolumeKg } from "@/src/lib/sets";
// No importar de "stats/index": trae "server-only" y rompe los scripts con tsx.
import { getGoalHistory } from "@/src/server/stats/goal";
import { weekCountsDaysFrom } from "@/src/server/stats/week-config";
import { firstOfEach, seasonEvents, type BadgeEvents } from "./events";
import type { MetricActivity, MetricContext, MetricSource } from "./metrics";

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
export const ALL_SOURCES: readonly MetricSource[] = ["activities", "reactions", "copies", "seasons"];

/** Agrupa los músculos de un ejercicio por `groupKey`, sumando porcentajes (p. ej. cuádriceps + glúteos → legs). */
function muscleGroupsOf(muscles: { percentage: number; muscle: { groupKey: string } }[]) {
  const byGroup = new Map<string, number>();
  for (const m of muscles) byGroup.set(m.muscle.groupKey, (byGroup.get(m.muscle.groupKey) ?? 0) + m.percentage);
  return [...byGroup.entries()].map(([groupKey, percentage]) => ({ groupKey, percentage }));
}

async function loadActivities(tx: Tx, userId: string): Promise<MetricActivity[]> {
  const rows = await tx.activity.findMany({
    where: { userId },
    select: {
      id: true,
      startedAt: true,
      durationMinutes: true,
      activityCategory: { select: { slug: true } },
      media: { where: { status: "ready" }, take: 1, select: { id: true } },
      exercises: {
        select: {
          exerciseId: true,
          sets: { select: { completed: true, reps: true, weightKg: true, drops: true } },
          exercise: { select: { muscles: { select: { percentage: true, muscle: { select: { groupKey: true } } } } } },
        },
      },
    },
  });
  return rows.map((a) => ({
    id: a.id,
    startedAt: a.startedAt,
    durationMinutes: a.durationMinutes,
    categorySlug: a.activityCategory.slug,
    hasPhoto: a.media.length > 0,
    sets: a.exercises.flatMap((ae) => {
      const muscleGroups = muscleGroupsOf(ae.exercise.muscles);
      return ae.sets.map((s) => ({
        completed: s.completed,
        exerciseId: ae.exerciseId,
        volumeKg: setVolumeKg({ reps: s.reps, weightKg: s.weightKg, drops: parseDrops(s.drops) }),
        muscleGroups,
      }));
    }),
  }));
}

async function loadReactions(tx: Tx, userId: string): Promise<BadgeEvents> {
  const [given, received] = await Promise.all([
    tx.reaction.findMany({ where: { userId, activity: { userId: { not: userId } } }, select: { activityId: true, createdAt: true } }),
    tx.reaction.findMany({ where: { userId: { not: userId }, activity: { userId } }, select: { createdAt: true } }),
  ]);
  return {
    // Una por entrenamiento, no una por emoji: si no, se infla poniendo todos.
    reactions_given: firstOfEach(given, (r) => r.activityId, (r) => r.createdAt),
    reactions_received: received.map((r) => r.createdAt),
  };
}

async function loadCopies(tx: Tx, userId: string): Promise<BadgeEvents> {
  const rows = await tx.routine.findMany({
    where: { userId: { not: userId }, copiedFrom: { userId } },
    select: { userId: true, copiedFromRoutineId: true, createdAt: true },
  });
  // Duplicar la copia propia conserva el original: no es otra persona copiándola.
  return { routine_copies: firstOfEach(rows, (r) => `${r.userId}:${r.copiedFromRoutineId}`, (r) => r.createdAt) };
}

/** Solo temporadas con los resultados publicados: antes, una insignia nueva diría quién ganó. */
async function loadSeasons(tx: Tx, userId: string): Promise<BadgeEvents> {
  const published = { finalizedAt: { not: null }, resultsPublishedAt: { not: null } };
  const [standings, awards] = await Promise.all([
    tx.seasonStanding.findMany({
      where: { userId, state: "active", season: published },
      select: {
        rank: true,
        activities: true,
        season: { select: { finalizedAt: true, _count: { select: { standings: { where: { state: "active", activities: { gt: 0 } } } } } } },
      },
    }),
    tx.seasonAwardWinner.findMany({
      // "El Fantasma" premia no haber ido: no suma.
      where: { userId, seasonAward: { awardType: { not: "ghost" }, season: published } },
      select: { seasonAward: { select: { season: { select: { finalizedAt: true } } } } },
    }),
  ]);
  return {
    ...seasonEvents(standings.map((s) => ({ at: s.season.finalizedAt!, rank: s.rank, activities: s.activities, people: s.season._count.standings }))),
    season_awards: awards.map((w) => w.seasonAward.season.finalizedAt!),
  };
}

/** El contexto de las métricas, leyendo solo las fuentes pedidas. */
export async function loadMetricContext(tx: Tx, user: { id: string; timezone: string }, sources: readonly MetricSource[] = ALL_SOURCES): Promise<MetricContext> {
  const has = (s: MetricSource) => sources.includes(s);
  const [activities, goals, reactions, copies, seasons] = await Promise.all([
    has("activities") ? loadActivities(tx, user.id) : [],
    has("activities") ? getGoalHistory(user.id, tx) : [],
    has("reactions") ? loadReactions(tx, user.id) : {},
    has("copies") ? loadCopies(tx, user.id) : {},
    has("seasons") ? loadSeasons(tx, user.id) : {},
  ]);
  return { activities, events: { ...reactions, ...copies, ...seasons }, timezone: user.timezone, goals, countsDaysFrom: weekCountsDaysFrom(), now: new Date() };
}
