import "server-only";
import { prisma } from "@/src/lib/db";
import { dbDateToLocalDate, localDateOf, weekKeyOf } from "@/src/lib/time";
import type { ScoringEffect } from "@/src/server/scoring";
import { weekTarget } from "@/src/server/scoring/compute";
import { passedPerson, standingsView } from "@/src/server/seasons/visibility";
import { getUserStats } from "@/src/server/stats";
import { aheadOf, climbed, duelRivals, findNewRecords, passedUsers, rowName, standingsWindow } from "../celebration";
import type { Celebration, MiniStanding, SeasonStandingWindow } from "../types";
import { getWorkoutPoints } from "./points";

/** El récord es el mejor peso del ejercicio, sea cual sea el tipo de serie. */
const RECORD_SETS = { completed: true, weightKg: { gt: 0 } };

/** El lugar en la tabla, según lo que esta persona puede ver. Con puntos tapados no hay filas: va `place`. */
async function seasonWindow(userId: string, e: ScoringEffect): Promise<SeasonStandingWindow> {
  const [view, season] = await Promise.all([
    standingsView({ seasonId: e.seasonId, viewerId: userId }),
    prisma.season.findUniqueOrThrow({ where: { id: e.seasonId }, select: { weeklyGoal: true, startDate: true, endDate: true, group: { select: { timezone: true } } } }),
  ]);
  const weeklyGoal = weekTarget(
    { weeklyGoal: season.weeklyGoal, startDate: dbDateToLocalDate(season.startDate), endDate: dbDateToLocalDate(season.endDate) },
    weekKeyOf(new Date(), season.group.timezone)
  );
  const empty = { seasonId: e.seasonId, meId: userId, weeklyGoal, rows: [], rivals: [], passed: [], ahead: null, place: null };
  if (view.sealed) return empty;
  if (view.mode !== "all" && !view.revealed) {
    if (!view.me || view.me.points === null) return empty;
    const passed = view.mode === "chase" && climbed(e) ? await passedPerson(e.seasonId, userId, e.rankBefore!, e.rankAfter) : null;
    return { ...empty, place: { mode: view.mode, me: view.me, above: view.above, passed: passed && rowName(passed), totalWeeks: view.totalWeeks } };
  }
  const rows = view.rows.flatMap<MiniStanding>((r) => (r.rank === null || r.points === null ? [] : [{ ...r, rank: r.rank, points: r.points }]));
  return {
    ...empty,
    rows: standingsWindow(rows, userId),
    rivals: duelRivals(rows, userId),
    passed: climbed(e) ? passedUsers(rows, userId, e.rankBefore!, e.rankAfter) : [],
    ahead: aheadOf(rows, userId, e.totalBefore),
  };
}

/**
 * Datos de la secuencia de festejo de un entrenamiento recién creado: número de entrenamiento,
 * la semana (si es la actual), récords de peso y, por temporada, su lugar en el ranking con sus vecinos
 * y a quiénes pasó.
 * Se llama después de guardar; si algo falla, el que llama sigue sin festejo (no rompe el guardado).
 */
export async function getWorkoutCelebration(userId: string, activityId: string, scoring: ScoringEffect[]): Promise<Celebration> {
  const activity = await prisma.activity.findUniqueOrThrow({
    where: { id: activityId },
    select: {
      startedAt: true,
      user: { select: { timezone: true } },
      exercises: {
        select: {
          exerciseId: true,
          exercise: { select: { name: true } },
          sets: { where: RECORD_SETS, select: { weightKg: true, reps: true } },
        },
      },
    },
  });

  const exerciseIds = [...new Set(activity.exercises.map((e) => e.exerciseId))];
  const [workoutNumber, stats, previous, standings, points] = await Promise.all([
    prisma.activity.count({ where: { userId } }),
    getUserStats(userId),
    exerciseIds.length
      ? prisma.activitySet.findMany({
          where: {
            ...RECORD_SETS,
            activityExercise: { exerciseId: { in: exerciseIds }, activityId: { not: activityId }, activity: { userId } },
          },
          select: { weightKg: true, activityExercise: { select: { exerciseId: true } } },
        })
      : [],
    Promise.all(scoring.map((e) => seasonWindow(userId, e))),
    getWorkoutPoints(activityId, userId),
  ]);

  const previousBest = new Map<string, number>();
  for (const s of previous) {
    const id = s.activityExercise.exerciseId;
    previousBest.set(id, Math.max(previousBest.get(id) ?? 0, s.weightKg ?? 0));
  }
  const records = findNewRecords(
    activity.exercises.flatMap((e) =>
      e.sets.map((s) => ({ exerciseId: e.exerciseId, exerciseName: e.exercise.name, weightKg: s.weightKg ?? 0, reps: s.reps }))
    ),
    previousBest
  );

  const inCurrentWeek = weekKeyOf(activity.startedAt, activity.user.timezone) === stats.thisWeek.weekKey;
  const { done, goal, countsDays, days } = stats.thisWeek;
  const tz = activity.user.timezone;
  const today = localDateOf(new Date(), tz);
  const trainedOn = localDateOf(activity.startedAt, tz);
  // Contando días, el segundo entrenamiento del mismo día no suma: esa semana ya se festejó.
  const counted = !countsDays || days.find((d) => d.date === trainedOn)?.count === 1;
  return {
    today: trainedOn === today,
    workoutNumber,
    week: inCurrentWeek ? { done, goal, countsDays, counted, justMet: counted && done === goal, perfectStreak: stats.currentStreakWeeks, days: days.map(({ date, count }) => ({ date, count })), today } : null,
    records,
    standings,
    points,
  };
}
