import "server-only";
import { prisma } from "@/src/lib/db";
import { parseDrops, setVolumeKg } from "@/src/lib/sets";
import { localDateOf, weekKeyOf, type WeekKey } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import {
  computeMuscleMinutes,
  computePersonalRecords,
  computeUserStats,
  type StatsActivity,
  type StatsRange,
  type StatsSet,
  type UserStats,
} from "./compute";
import { getGoalHistory } from "./goal";
import { weekCountsDaysFrom } from "./week-config";

async function calendarOf(userId: string): Promise<{ tz: string; signupWeek: WeekKey }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true, createdAt: true } });
  if (!user) throw new Error("Usuario inexistente");
  return { tz: user.timezone, signupWeek: weekKeyOf(user.createdAt, user.timezone) };
}

const readActivities = (userId: string) =>
  prisma.activity.findMany({
    where: { userId },
    select: { id: true, startedAt: true, durationMinutes: true, activityCategoryId: true, activityCategory: { select: { slug: true, name: true } } },
  });

export type ProfileStats = Pick<UserStats, "thisWeek" | "currentStreakWeeks" | "perfectWeeks" | "goalProgress"> & {
  totals: Pick<UserStats["totals"], "workouts" | "minutes">;
};

/** Los números de un perfil, de siempre: los mismos que da `getUserStats` con `range: "all"`, sin leer las series. */
export async function getProfileStats(userId: string, opts: { now?: Date } = {}): Promise<ProfileStats> {
  const { tz, signupWeek } = await calendarOf(userId);
  const [activities, goals] = await Promise.all([readActivities(userId), getGoalHistory(userId)]);
  const s = computeUserStats(
    activities.map((a) => ({
      id: a.id,
      startedAt: a.startedAt,
      durationMinutes: a.durationMinutes,
      categoryId: a.activityCategoryId,
      categoryName: categoryLabel({ activityCategory: a.activityCategory }),
      // Sin las series no hay kilos: por eso no salen en `ProfileStats`.
      volumeKg: 0,
      sets: 0,
    })),
    { tz, signupWeek, goals, countsDaysFrom: weekCountsDaysFrom(), now: opts.now ?? new Date(), range: "all" }
  );
  return {
    thisWeek: s.thisWeek,
    currentStreakWeeks: s.currentStreakWeeks,
    perfectWeeks: s.perfectWeeks,
    goalProgress: s.goalProgress,
    totals: { workouts: s.totals.workouts, minutes: s.totals.minutes },
  };
}

/**
 * Estadísticas personales de `userId` en SU zona horaria. Lee TODAS sus actividades (sin `take`):
 * 3 queries con `select` mínimo (actividades, series completadas, ejercicios con músculos).
 */
export async function getUserStats(userId: string, opts: { range?: StatsRange; now?: Date } = {}): Promise<UserStats> {
  const { tz, signupWeek } = await calendarOf(userId);

  const [activities, sets, goals] = await Promise.all([
    readActivities(userId),
    prisma.activitySet.findMany({
      where: { completed: true, activityExercise: { activity: { userId } } },
      select: { weightKg: true, reps: true, drops: true, activityExercise: { select: { activityId: true, exerciseId: true } } },
    }),
    getGoalHistory(userId),
  ]);

  const exerciseIds = [...new Set(sets.map((s) => s.activityExercise.exerciseId))];
  const exercises = exerciseIds.length
    ? await prisma.exercise.findMany({
        where: { id: { in: exerciseIds } },
        select: { id: true, name: true, muscles: { select: { percentage: true, muscle: { select: { id: true, name: true, groupKey: true } } } } },
      })
    : [];

  const perActivity = new Map<string, { volumeKg: number; sets: number }>();
  /** activityId → exerciseId → series completadas. */
  const setsByActivityExercise = new Map<string, Map<string, number>>();
  for (const s of sets) {
    const { activityId, exerciseId } = s.activityExercise;
    const byEx = setsByActivityExercise.get(activityId) ?? new Map<string, number>();
    byEx.set(exerciseId, (byEx.get(exerciseId) ?? 0) + 1);
    setsByActivityExercise.set(activityId, byEx);
    const agg = perActivity.get(activityId) ?? { volumeKg: 0, sets: 0 };
    agg.sets++;
    agg.volumeKg += setVolumeKg({ ...s, drops: parseDrops(s.drops) });
    perActivity.set(activityId, agg);
  }

  const statsActivities: StatsActivity[] = activities.map((a) => ({
    id: a.id,
    startedAt: a.startedAt,
    durationMinutes: a.durationMinutes,
    categoryId: a.activityCategoryId,
    // Todas las "Otra" suman juntas: acá va el nombre de la categoría, no el que escribió cada uno.
    categoryName: categoryLabel({ activityCategory: a.activityCategory }),
    volumeKg: perActivity.get(a.id)?.volumeKg ?? 0,
    sets: perActivity.get(a.id)?.sets ?? 0,
  }));

  const startedAtById = new Map(activities.map((a) => [a.id, a.startedAt]));
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const statsSets: StatsSet[] = sets.map((s) => ({
    activityId: s.activityExercise.activityId,
    exerciseId: s.activityExercise.exerciseId,
    exerciseName: exerciseById.get(s.activityExercise.exerciseId)?.name ?? "Ejercicio",
    startedAt: startedAtById.get(s.activityExercise.activityId)!,
    weightKg: s.weightKg,
    reps: s.reps,
  }));

  const base = computeUserStats(statsActivities, {
    tz,
    signupWeek,
    goals,
    countsDaysFrom: weekCountsDaysFrom(),
    now: opts.now ?? new Date(),
    range: opts.range,
  });

  const inRange = activities.filter((a) => {
    const date = localDateOf(a.startedAt, tz);
    return date >= base.range.from && date <= base.range.to;
  });

  return {
    ...base,
    muscleMinutes: computeMuscleMinutes(
      inRange.map((a) => ({
        activityId: a.id,
        durationMinutes: a.durationMinutes,
        exercises: [...(setsByActivityExercise.get(a.id) ?? [])].map(([exerciseId, n]) => ({ exerciseId, sets: n })),
      })),
      new Map(
        exercises.map((e) => [
          e.id,
          e.muscles.map((m) => ({ muscleId: m.muscle.id, name: m.muscle.name, groupKey: m.muscle.groupKey, percentage: m.percentage })),
        ])
      )
    ),
    personalRecords: computePersonalRecords(statsSets, tz),
  };
}
