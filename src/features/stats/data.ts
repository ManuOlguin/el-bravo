import "server-only";
/** Lo que Stats muestra y `getUserStats` no trae: kilos y series del período, marcas, días dobles. */
import { prisma } from "@/src/lib/db";
import { parseDrops, setVolumeKg } from "@/src/lib/sets";
import { localDateOf, type LocalDate } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import { computeMarks, exerciseSamples, type ExerciseSet, type Mark, type MarkSample } from "./marks";

/** Tus últimas veces en una actividad, para su hoja. */
export type ActivityDetail = { slug: string; recent: { id: string; title: string; date: LocalDate; minutes: number }[] };
const MAX_RECENT = 6;

export type StatsExtras = {
  /** Del período: de `start` a `end`, los dos días incluidos. */
  volumeKg: number;
  sets: number;
  minutes: number;
  longest: { id: string; minutes: number; date: LocalDate } | null;
  /** Por `categoryId`, del período. */
  activities: Record<string, ActivityDetail>;
  /** Días del período con dos entrenamientos o más, del más nuevo al más viejo. */
  doubleDays: LocalDate[];
  /** De siempre: los días con entrenamiento y cuántos tuvo cada uno. Para el calendario del historial. */
  trainedDays: Record<LocalDate, number>;
  /** De siempre: no dependen del período. */
  marks: Mark[];
  /** Con lo hecho en el período y nada más. */
  periodMarks: Mark[];
};

export async function getStatsExtras(userId: string, opts: { tz: string; start: LocalDate; end?: LocalDate }): Promise<StatsExtras> {
  const [activities, sets] = await Promise.all([
    prisma.activity.findMany({
      where: { userId },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        startedAt: true,
        durationMinutes: true,
        customCategoryName: true,
        activityCategoryId: true,
        activityCategory: { select: { slug: true, name: true, usesExercises: true } },
        routine: { select: { name: true } },
      },
    }),
    prisma.activitySet.findMany({
      where: { completed: true, activityExercise: { activity: { userId } } },
      select: {
        weightKg: true,
        reps: true,
        drops: true,
        activityExercise: { select: { activityId: true, exerciseId: true, exercise: { select: { name: true } } } },
      },
    }),
  ]);

  const inRange = activities.filter((a) => {
    const date = localDateOf(a.startedAt, opts.tz);
    return date >= opts.start && (!opts.end || date <= opts.end);
  });
  const rangeIds = new Set(inRange.map((a) => a.id));
  const startedAt = new Map(activities.map((a) => [a.id, a.startedAt]));

  let volumeKg = 0;
  let setCount = 0;
  const exerciseSets: (ExerciseSet & { activityId: string })[] = [];
  for (const s of sets) {
    const { activityId, exerciseId, exercise } = s.activityExercise;
    if (rangeIds.has(activityId)) {
      setCount++;
      volumeKg += setVolumeKg({ ...s, drops: parseDrops(s.drops) });
    }
    exerciseSets.push({ activityId, exerciseId, name: exercise.name, weightKg: s.weightKg, reps: s.reps, startedAt: startedAt.get(activityId)! });
  }
  const marksOf = (done: typeof activities, doneSets: ExerciseSet[]) => {
    const samples: MarkSample[] = exerciseSamples(doneSets);
    for (const a of done) {
      const c = a.activityCategory;
      // "Otra" junta actividades distintas: comparar sus minutos no dice nada.
      if (!c.usesExercises && c.slug !== "other")
        samples.push({ key: `category:${c.slug}`, name: categoryLabel(a), unit: "min", value: a.durationMinutes, startedAt: a.startedAt });
    }
    return computeMarks(samples, opts.tz);
  };

  const perDay = new Map<LocalDate, number>();
  for (const a of inRange) {
    const d = localDateOf(a.startedAt, opts.tz);
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }
  const trainedDays: Record<LocalDate, number> = {};
  for (const a of activities) {
    const d = localDateOf(a.startedAt, opts.tz);
    trainedDays[d] = (trainedDays[d] ?? 0) + 1;
  }
  const byCategory: Record<string, ActivityDetail> = {};
  for (const a of inRange) {
    const detail = (byCategory[a.activityCategoryId] ??= { slug: a.activityCategory.slug, recent: [] });
    if (detail.recent.length === MAX_RECENT) continue;
    detail.recent.push({
      id: a.id,
      title: a.routine?.name ?? categoryLabel(a),
      date: localDateOf(a.startedAt, opts.tz),
      minutes: a.durationMinutes,
    });
  }
  const longest = inRange.reduce<(typeof inRange)[number] | null>((best, a) => (!best || a.durationMinutes > best.durationMinutes ? a : best), null);

  return {
    volumeKg,
    sets: setCount,
    minutes: inRange.reduce((n, a) => n + a.durationMinutes, 0),
    longest: longest && { id: longest.id, minutes: longest.durationMinutes, date: localDateOf(longest.startedAt, opts.tz) },
    activities: byCategory,
    doubleDays: [...perDay].filter(([, n]) => n > 1).map(([d]) => d),
    trainedDays,
    marks: marksOf(activities, exerciseSets),
    periodMarks: marksOf(inRange, exerciseSets.filter((s) => rangeIds.has(s.activityId))),
  };
}
