/**
 * Métricas de por vida para insignias (roadmap D2). Funciones puras: no hay I/O.
 * El valor de cada métrica se compara contra los umbrales de `BadgeLevel` en `evaluate.ts`.
 */
import { localDateOf, localTimeOf, weekKeyOfLocalDate, type LocalDate } from "@/src/lib/time";
import { bestStreak, countByWeek, metWeeks, type WeekRules } from "@/src/server/stats/week";
import type { BadgeEvents } from "./events";

export type MetricSet = {
  completed: boolean;
  exerciseId: string;
  /** Kilos movidos en la serie, con sus bajadas. */
  volumeKg: number;
  muscleGroups: { groupKey: string; percentage: number }[];
};

export type MetricActivity = {
  id: string;
  startedAt: Date;
  durationMinutes: number;
  categorySlug: string;
  hasPhoto: boolean;
  sets: MetricSet[];
};

/** De dónde sale el número: cada cosa que pasa recalcula solo lo suyo. */
export type MetricSource = "activities" | "reactions" | "copies" | "seasons";

export const METRIC_SOURCE = {
  total_workouts: "activities",
  category_workouts: "activities",
  best_goal_streak: "activities",
  goal_weeks: "activities",
  full_weeks: "activities",
  long_workouts: "activities",
  muscle_sets: "activities",
  volume_kg: "activities",
  distinct_exercises: "activities",
  distinct_categories: "activities",
  total_minutes: "activities",
  early_workouts: "activities",
  late_workouts: "activities",
  weekend_workouts: "activities",
  weekday_days: "activities",
  photo_workouts: "activities",
  reactions_given: "reactions",
  reactions_received: "reactions",
  routine_copies: "copies",
  seasons_finished: "seasons",
  season_podiums: "seasons",
  season_titles: "seasons",
  season_awards: "seasons",
} as const satisfies Record<string, MetricSource>;

export type MetricKey = keyof typeof METRIC_SOURCE;
export const METRIC_KEYS = Object.keys(METRIC_SOURCE) as MetricKey[];

/** Si alguien borra su copia de una rutina, el autor no pierde lo que ya sumó. */
export const NEVER_DROPS: ReadonlySet<MetricKey> = new Set<MetricKey>(["routine_copies"]);

export type MetricParams = {
  categories?: string[];
  groupKey?: string;
  minPercentage?: number;
  beforeHour?: number;
  fromHour?: number;
  minMinutes?: number;
  minDays?: number;
  /** 0 domingo … 6 sábado. */
  weekday?: number;
};

export type MetricContext = {
  activities: MetricActivity[];
  /** Lo que no sale de los entrenamientos. Sin esto, esas métricas valen 0. */
  events?: BadgeEvents;
  timezone: string;
  now: Date;
} & WeekRules;

export function isMetricKey(value: string): value is MetricKey {
  return Object.hasOwn(METRIC_SOURCE, value);
}

type Local = { timezone: string; date: LocalDate; hour: number; weekday: number };
const localCache = new WeakMap<MetricActivity, Local>();

/** Día y hora en la zona de la persona. Se guarda: las fechas de cada rango repasan los mismos entrenamientos muchas veces. */
function localOf(a: MetricActivity, timezone: string): Local {
  const known = localCache.get(a);
  if (known?.timezone === timezone) return known;
  const date = localDateOf(a.startedAt, timezone);
  const local = {
    timezone,
    date,
    hour: Number(localTimeOf(a.startedAt, timezone).slice(0, 2)),
    weekday: new Date(`${date}T12:00:00Z`).getUTCDay(),
  };
  localCache.set(a, local);
  return local;
}

/** Semanas cumplidas, con el objetivo que valía en cada una. */
function goalWeeks({ activities, timezone, goals, countsDaysFrom }: MetricContext) {
  return metWeeks(countByWeek(activities.map((a) => localOf(a, timezone).date), countsDaysFrom), goals);
}

/** Semanas con al menos `minDays` días distintos entrenados. */
function fullWeeks({ activities, timezone }: MetricContext, minDays: number): number {
  const perWeek = new Map<string, number>();
  for (const date of new Set(activities.map((a) => localOf(a, timezone).date))) {
    const week = weekKeyOfLocalDate(date);
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  return [...perWeek.values()].filter((days) => days >= minDays).length;
}

/** Series completas cuyo ejercicio trabaja `groupKey` con ≥ `minPercentage` % (sumando los músculos del grupo). */
function muscleSets(activities: MetricActivity[], groupKey: string | undefined, minPercentage: number): number {
  if (!groupKey) return 0;
  let n = 0;
  for (const s of activities.flatMap((a) => a.sets)) {
    if (!s.completed) continue;
    const pct = s.muscleGroups.reduce((acc, m) => (m.groupKey === groupKey ? acc + m.percentage : acc), 0);
    if (pct > 0 && pct >= minPercentage) n++;
  }
  return n;
}

const doneSets = (activities: MetricActivity[]) => activities.flatMap((a) => a.sets.filter((s) => s.completed));

export function computeMetric(key: MetricKey, params: MetricParams, ctx: MetricContext): number {
  const { activities, timezone } = ctx;
  const count = (test: (a: MetricActivity, local: Local) => boolean) => activities.filter((a) => test(a, localOf(a, timezone))).length;
  switch (key) {
    case "total_workouts":
      return activities.length;
    case "category_workouts": {
      const cats = new Set(params.categories ?? []);
      return activities.filter((a) => cats.has(a.categorySlug)).length;
    }
    case "best_goal_streak":
      return bestStreak(goalWeeks(ctx));
    case "goal_weeks":
      return goalWeeks(ctx).size;
    case "full_weeks":
      return fullWeeks(ctx, params.minDays ?? 5);
    case "long_workouts":
      return activities.filter((a) => a.durationMinutes >= (params.minMinutes ?? 90)).length;
    case "muscle_sets":
      return muscleSets(activities, params.groupKey, params.minPercentage ?? 30);
    case "volume_kg":
      return Math.round(doneSets(activities).reduce((kg, s) => kg + s.volumeKg, 0));
    case "distinct_exercises":
      return new Set(doneSets(activities).map((s) => s.exerciseId)).size;
    case "distinct_categories":
      return new Set(activities.map((a) => a.categorySlug)).size;
    case "total_minutes":
      return activities.reduce((acc, a) => acc + a.durationMinutes, 0);
    case "early_workouts":
      return count((_, l) => l.hour < (params.beforeHour ?? 8));
    case "late_workouts":
      return count((_, l) => l.hour >= (params.fromHour ?? 21));
    case "weekend_workouts":
      return count((_, l) => l.weekday === 0 || l.weekday === 6);
    case "weekday_days":
      return new Set(activities.map((a) => localOf(a, timezone)).filter((l) => l.weekday === (params.weekday ?? 1)).map((l) => l.date)).size;
    case "photo_workouts":
      return activities.filter((a) => a.hasPhoto).length;
    case "reactions_given":
    case "reactions_received":
    case "routine_copies":
    case "seasons_finished":
    case "season_podiums":
    case "season_titles":
    case "season_awards":
      return ctx.events?.[key]?.length ?? 0;
    default: {
      const never: never = key;
      throw new Error(`Métrica desconocida: ${String(never)}`);
    }
  }
}
