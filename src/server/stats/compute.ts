/**
 * Estadísticas personales (W2-4). Funciones puras: sin I/O y sin depender de la zona del proceso.
 * Todo cálculo de semanas y días pasa por `src/lib/time` con la zona del usuario.
 *
 * "Semana cumplida" = semana (lunes a domingo, zona del usuario) que llega al objetivo que valía entonces.
 * Qué se cuenta lo decide `week.ts`, el mismo que usa la insignia "Imparable": así ambos números coinciden.
 */
import { addDays, addWeeks, localDateOf, localTimeOf, weekKeyOf, weekKeyOfLocalDate, type LocalDate, type WeekKey } from "@/src/lib/time";
import { goalForWeek, type GoalHistory } from "./goal";
import { bestStreak, countByWeek, metWeeks, streakEndingAt, weekCountsDays } from "./week";

export type StatsActivity = {
  id: string;
  startedAt: Date;
  durationMinutes: number;
  categoryId: string;
  categoryName: string;
  volumeKg: number;
  sets: number;
};

/** Rango del selector de /stats. Afecta todo lo que tiene "del rango" en `UserStats`. */
export type StatsRange = "4w" | "12w" | "all";
export const STATS_RANGES: readonly StatsRange[] = ["4w", "12w", "all"];
export function isStatsRange(v: unknown): v is StatsRange {
  return typeof v === "string" && (STATS_RANGES as readonly string[]).includes(v);
}

export type PersonalRecord = {
  exerciseId: string;
  exerciseName: string;
  bestWeightKg: number | null;
  bestReps: number | null;
  date: LocalDate;
};

/** Franja horaria (hora local de inicio): madrugada 0–6, mañana 6–12, tarde 12–18, noche 18–24. */
export type Daypart = "late" | "morning" | "afternoon" | "night";
export const DAYPARTS: readonly Daypart[] = ["morning", "afternoon", "night", "late"];

export type UserStats = {
  thisWeek: {
    weekKey: WeekKey;
    /** Entrenamientos, aunque haya dos el mismo día. */
    workouts: number;
    /** Lo que cuenta para el objetivo. Es el único número que se muestra como "cuántos llevás". */
    done: number;
    goal: number;
    /** `done` son días distintos (desde el corte) o entrenamientos (antes). */
    countsDays: boolean;
    days: { date: LocalDate; count: number }[];
  };
  /** Semanas consecutivas cumpliendo el objetivo, terminando en la actual (si ya cumple) o en la anterior. */
  currentStreakWeeks: number;
  /** Semanas seguidas con ≥ 1 entrenamiento, sin la del registro si no se cumplió. Solo para la frase de quien viene entrenando con la racha en cero (R1). */
  activeWeeksStreak: number;
  bestStreakWeeks: number;
  /** Total de semanas con el objetivo cumplido. */
  perfectWeeks: number;
  /** Semanas que cubre el rango elegido: de `start` (lunes) a la actual. */
  range: { start: WeekKey; weeks: number };
  totals: { workouts: number; minutes: number; volumeKg: number; sets: number };
  /** Últimas 12 semanas (sin contar las anteriores al primer entrenamiento). */
  averages: { workoutsPerWeek: number; minutesPerWorkout: number };
  longestWorkoutMinutes: number;
  /** Del rango elegido (12 semanas por defecto), de la más vieja a la actual, con ceros. */
  weekly: { weekKey: WeekKey; workouts: number; minutes: number }[];
  /** Del rango elegido, por minutos desc. */
  byCategory: { categoryId: string; name: string; workouts: number; minutes: number }[];
  /** Entrenamientos de por vida por día de la semana: lunes..domingo. */
  byWeekday: number[];
  /**
   * Objetivo vs. hecho por semana, del rango (sin las semanas anteriores al primer entrenamiento).
   * `done` tope en `goal`; lo que sobra va a `extra`. La semana en curso tiene `current: true`.
   * `days`: días distintos con entrenamiento, para dibujarlos. No decide nada: antes del corte `done + extra`
   * cuenta entrenamientos, y una semana puede estar cumplida con menos días que el objetivo.
   * `skipped`: la semana del registro, si terminó sin cumplirse. No es cumplida ni fallida: no entra en ninguna cuenta.
   */
  goalProgress: { weekKey: WeekKey; goal: number; done: number; extra: number; days: number; current: boolean; skipped?: true }[];
  /** Del rango, lunes..domingo. */
  byWeekdayInRange: { workouts: number; minutes: number }[];
  /** Del rango, en el orden de `DAYPARTS`. */
  byDaypart: { key: Daypart; workouts: number; minutes: number }[];
  /** Del rango: minutos atribuidos a cada grupo y músculo (ver `computeMuscleMinutes`). */
  muscleMinutes: MuscleMinutes;
  /** Top 10 por peso. */
  personalRecords: PersonalRecord[];
};

export type StatsContext = {
  tz: string;
  goals: GoalHistory;
  countsDaysFrom: string | null;
  now: Date;
  range?: StatsRange;
  /** La semana en que se registró: solo cuenta si la cumplió, porque pudo empezarla tarde. */
  signupWeek?: WeekKey;
};

const AVERAGE_WEEKS = 12;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Cantidad de semanas (incluida la actual) que muestra cada rango. */
function rangeWeeks(range: StatsRange, current: WeekKey, firstWeek: WeekKey | null): number {
  if (range === "4w") return 4;
  if (range === "12w" || !firstWeek) return 12;
  let n = 1;
  for (let w = firstWeek; w < current; w = addWeeks(w, 1)) n++;
  return Math.max(12, n);
}

export function computeUserStats(
  activities: StatsActivity[],
  ctx: StatsContext
): Omit<UserStats, "personalRecords" | "muscleMinutes"> {
  const { tz, now } = ctx;
  const range = ctx.range ?? "12w";
  const current = weekKeyOf(now, tz);

  const perWeek = new Map<WeekKey, { workouts: number; minutes: number }>();
  const perDay = new Map<LocalDate, number>();
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  const totals = { workouts: 0, minutes: 0, volumeKg: 0, sets: 0 };
  let longest = 0;
  let firstWeek: WeekKey | null = null;
  const enriched: { week: WeekKey; a: StatsActivity }[] = [];

  for (const a of activities) {
    const date = localDateOf(a.startedAt, tz);
    const week = weekKeyOfLocalDate(date);
    enriched.push({ week, a });
    const w = perWeek.get(week) ?? { workouts: 0, minutes: 0 };
    w.workouts++;
    w.minutes += a.durationMinutes;
    perWeek.set(week, w);
    perDay.set(date, (perDay.get(date) ?? 0) + 1);
    byWeekday[Math.round((Date.parse(date) - Date.parse(week)) / 86_400_000)]++;
    totals.workouts++;
    totals.minutes += a.durationMinutes;
    totals.volumeKg += a.volumeKg;
    totals.sets += a.sets;
    longest = Math.max(longest, a.durationMinutes);
    if (firstWeek === null || week < firstWeek) firstWeek = week;
  }
  totals.volumeKg = round1(totals.volumeKg);

  const counts = countByWeek(enriched.map(({ a }) => localDateOf(a.startedAt, tz)), ctx.countsDaysFrom);
  const met = metWeeks(counts, ctx.goals);
  const { signupWeek } = ctx;
  const skipped = signupWeek && signupWeek < current && !met.has(signupWeek) ? signupWeek : null;

  // Serie semanal del rango elegido.
  const nWeeks = rangeWeeks(range, current, firstWeek);
  const rangeStart = addWeeks(current, -(nWeeks - 1));
  const weekly = Array.from({ length: nWeeks }, (_, i) => {
    const weekKey = addWeeks(rangeStart, i);
    const w = perWeek.get(weekKey);
    return { weekKey, workouts: w?.workouts ?? 0, minutes: w?.minutes ?? 0 };
  });

  const cats = new Map<string, { categoryId: string; name: string; workouts: number; minutes: number }>();
  for (const { week, a } of enriched) {
    if (week < rangeStart || week > current) continue;
    const c = cats.get(a.categoryId) ?? { categoryId: a.categoryId, name: a.categoryName, workouts: 0, minutes: 0 };
    c.workouts++;
    c.minutes += a.durationMinutes;
    cats.set(a.categoryId, c);
  }
  const byWeekdayInRange = Array.from({ length: 7 }, () => ({ workouts: 0, minutes: 0 }));
  const dayparts = new Map<Daypart, { workouts: number; minutes: number }>(DAYPARTS.map((k) => [k, { workouts: 0, minutes: 0 }]));
  for (const { week, a } of enriched) {
    if (week < rangeStart || week > current) continue;
    const date = localDateOf(a.startedAt, tz);
    const wd = byWeekdayInRange[Math.round((Date.parse(date) - Date.parse(week)) / 86_400_000)];
    wd.workouts++;
    wd.minutes += a.durationMinutes;
    const dp = dayparts.get(daypartOf(localTimeOf(a.startedAt, tz)))!;
    dp.workouts++;
    dp.minutes += a.durationMinutes;
  }

  const goalProgress: UserStats["goalProgress"] = [];
  if (firstWeek) {
    const daysPerWeek = new Map<WeekKey, number>();
    for (const date of perDay.keys()) {
      const week = weekKeyOfLocalDate(date);
      daysPerWeek.set(week, (daysPerWeek.get(week) ?? 0) + 1);
    }
    // Sin penalizar las semanas anteriores al primer entrenamiento.
    for (let w = firstWeek > rangeStart ? firstWeek : rangeStart; w <= current; w = addWeeks(w, 1)) {
      const n = counts.get(w) ?? 0;
      const goal = goalForWeek(ctx.goals, w);
      goalProgress.push({ weekKey: w, goal, done: Math.min(n, goal), extra: Math.max(0, n - goal), days: daysPerWeek.get(w) ?? 0, current: w === current, ...(w === skipped ? { skipped: true as const } : {}) });
    }
  }

  const byCategory = [...cats.values()].sort((x, y) => y.minutes - x.minutes || y.workouts - x.workouts || x.name.localeCompare(y.name));

  // Promedios: últimas 12 semanas, sin penalizar a quien empezó hace menos.
  let avgStart = addWeeks(current, -(AVERAGE_WEEKS - 1));
  if (firstWeek && firstWeek > avgStart) avgStart = firstWeek;
  let avgWeeks = 0;
  let avgWorkouts = 0;
  let avgMinutes = 0;
  for (let w = avgStart; w <= current; w = addWeeks(w, 1)) {
    avgWeeks++;
    avgWorkouts += perWeek.get(w)?.workouts ?? 0;
    avgMinutes += perWeek.get(w)?.minutes ?? 0;
  }

  return {
    thisWeek: {
      weekKey: current,
      workouts: perWeek.get(current)?.workouts ?? 0,
      done: counts.get(current) ?? 0,
      goal: goalForWeek(ctx.goals, current),
      countsDays: weekCountsDays(current, ctx.countsDaysFrom),
      days: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(current, i);
        return { date, count: perDay.get(date) ?? 0 };
      }),
    },
    currentStreakWeeks: streakEndingAt(met, current),
    activeWeeksStreak: streakEndingAt(new Set(perWeek.keys()), current, skipped),
    bestStreakWeeks: bestStreak(met),
    perfectWeeks: met.size,
    range: { start: rangeStart, weeks: nWeeks },
    totals,
    averages: {
      workoutsPerWeek: avgWorkouts === 0 ? 0 : round1(avgWorkouts / avgWeeks),
      minutesPerWorkout: avgWorkouts === 0 ? 0 : Math.round(avgMinutes / avgWorkouts),
    },
    longestWorkoutMinutes: longest,
    weekly,
    byCategory,
    byWeekday,
    goalProgress,
    byWeekdayInRange,
    byDaypart: DAYPARTS.map((key) => ({ key, ...dayparts.get(key)! })),
  };
}

function daypartOf(time: string): Daypart {
  const h = Number(time.slice(0, 2));
  if (h < 6) return "late";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "night";
}

/** Una serie completada con su contexto (para récords). */
export type StatsSet = {
  activityId: string;
  exerciseId: string;
  exerciseName: string;
  startedAt: Date;
  weightKg: number | null;
  reps: number | null;
};

/**
 * Mejor marca por ejercicio: el mayor peso (y las reps de esa serie); sin peso, las mayores reps.
 * Vale cualquier tipo de serie, también el calentamiento.
 * A igual marca gana la primera vez que se logró. Top 10: primero los de peso (desc), después reps.
 */
export function computePersonalRecords(sets: StatsSet[], tz: string, limit = 10): PersonalRecord[] {
  const best = new Map<string, StatsSet>();
  const better = (s: StatsSet, b: StatsSet) => {
    const sw = s.weightKg ?? 0;
    const bw = b.weightKg ?? 0;
    if (sw !== bw) return sw > bw;
    const sr = s.reps ?? 0;
    const br = b.reps ?? 0;
    if (sr !== br) return sr > br;
    return s.startedAt < b.startedAt;
  };
  for (const s of sets) {
    const hasWeight = s.weightKg !== null && s.weightKg > 0;
    const hasReps = s.reps !== null && s.reps > 0;
    if (!hasWeight && !hasReps) continue;
    const b = best.get(s.exerciseId);
    if (!b || better(s, b)) best.set(s.exerciseId, s);
  }
  return [...best.values()]
    .map((s) => ({
      exerciseId: s.exerciseId,
      exerciseName: s.exerciseName,
      bestWeightKg: s.weightKg !== null && s.weightKg > 0 ? s.weightKg : null,
      bestReps: s.reps !== null && s.reps > 0 ? s.reps : null,
      date: localDateOf(s.startedAt, tz),
    }))
    .sort(
      (x, y) =>
        (y.bestWeightKg ?? -1) - (x.bestWeightKg ?? -1) || (y.bestReps ?? 0) - (x.bestReps ?? 0) || x.exerciseName.localeCompare(y.exerciseName)
    )
    .slice(0, limit);
}

export type MuscleMinutes = {
  groups: { groupKey: string; minutes: number }[];
  muscles: { muscleId: string; name: string; groupKey: string; minutes: number; workouts: number }[];
};

export type MuscleRef = { muscleId: string; name: string; groupKey: string; percentage: number };

/**
 * Minutos por músculo. La duración de cada actividad se reparte entre sus ejercicios según las series
 * completadas de cada uno, y la parte de cada ejercicio entre sus músculos según sus porcentajes
 * (normalizados). Actividades sin series con músculos (correr, fútbol…) no suman.
 * `workouts` = en cuántas actividades aparece el músculo.
 */
export function computeMuscleMinutes(
  activities: { activityId: string; durationMinutes: number; exercises: { exerciseId: string; sets: number }[] }[],
  musclesByExercise: Map<string, MuscleRef[]>
): MuscleMinutes {
  const muscles = new Map<string, { muscleId: string; name: string; groupKey: string; minutes: number; workouts: number }>();
  const groups = new Map<string, number>();
  for (const a of activities) {
    const withMuscles = a.exercises
      .map((e) => ({ sets: e.sets, muscles: (musclesByExercise.get(e.exerciseId) ?? []).filter((m) => m.percentage > 0) }))
      .filter((e) => e.sets > 0 && e.muscles.length > 0);
    const totalSets = withMuscles.reduce((acc, e) => acc + e.sets, 0);
    if (totalSets === 0 || a.durationMinutes <= 0) continue;
    const seen = new Set<string>();
    for (const e of withMuscles) {
      const exMinutes = (a.durationMinutes * e.sets) / totalSets;
      const pctTotal = e.muscles.reduce((acc, m) => acc + m.percentage, 0);
      for (const m of e.muscles) {
        const min = (exMinutes * m.percentage) / pctTotal;
        const cur = muscles.get(m.muscleId) ?? { muscleId: m.muscleId, name: m.name, groupKey: m.groupKey, minutes: 0, workouts: 0 };
        cur.minutes += min;
        if (!seen.has(m.muscleId)) {
          cur.workouts++;
          seen.add(m.muscleId);
        }
        muscles.set(m.muscleId, cur);
        groups.set(m.groupKey, (groups.get(m.groupKey) ?? 0) + min);
      }
    }
  }
  return {
    groups: [...groups.entries()]
      .map(([groupKey, minutes]) => ({ groupKey, minutes: Math.round(minutes) }))
      .filter((g) => g.minutes > 0)
      .sort((x, y) => y.minutes - x.minutes || x.groupKey.localeCompare(y.groupKey)),
    muscles: [...muscles.values()]
      .map((m) => ({ ...m, minutes: Math.round(m.minutes) }))
      .filter((m) => m.minutes > 0)
      .sort((x, y) => y.minutes - x.minutes || x.name.localeCompare(y.name)),
  };
}
