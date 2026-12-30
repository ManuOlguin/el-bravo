/**
 * Cómo se cuenta una semana personal (A4 y R7). Puro. Lo usan las estadísticas, la insignia
 * "Imparable" y el recordatorio del domingo, para que los tres den lo mismo.
 * Desde `countsDaysFrom` se cuentan días distintos; antes, entrenamientos. Así lo ganado no cambia.
 */
import { addWeeks, weekKeyOfLocalDate, type LocalDate, type WeekKey } from "@/src/lib/time";
import { goalForWeek, type GoalHistory } from "./goal-history";

export type WeekRules = { goals: GoalHistory; countsDaysFrom: string | null };

export function weekCountsDays(week: WeekKey, countsDaysFrom: string | null): boolean {
  return countsDaysFrom !== null && week >= countsDaysFrom;
}

/** `dates`: la fecha local de cada entrenamiento, con repetidos. */
export function countByWeek(dates: LocalDate[], countsDaysFrom: string | null): Map<WeekKey, number> {
  const out = new Map<WeekKey, number>();
  const seen = new Set<LocalDate>();
  for (const date of dates) {
    const week = weekKeyOfLocalDate(date);
    if (weekCountsDays(week, countsDaysFrom)) {
      if (seen.has(date)) continue;
      seen.add(date);
    }
    out.set(week, (out.get(week) ?? 0) + 1);
  }
  return out;
}

export function metWeeks(perWeek: Map<WeekKey, number>, goals: GoalHistory): Set<WeekKey> {
  return new Set([...perWeek].filter(([week, n]) => n >= goalForWeek(goals, week)).map(([week]) => week));
}

/** De cuántas semanas se habla en "Semanas cumplidas": la que está en curso entra cuando se cumple o termina, y la del registro, solo cumplida. */
export function countedWeeks(weeks: { done: number; goal: number; current: boolean; skipped?: true }[]): number {
  return weeks.filter((w) => w.done >= w.goal || (!w.current && !w.skipped)).length;
}

/** Semanas seguidas hasta la actual. La semana en curso suma si está, y si no está no corta. `skipped` ni suma ni corta. */
export function streakEndingAt(weeks: ReadonlySet<WeekKey>, current: WeekKey, skipped: WeekKey | null = null): number {
  let streak = weeks.has(current) ? 1 : 0;
  for (let w = addWeeks(current, -1); w === skipped || weeks.has(w); w = addWeeks(w, -1)) if (w !== skipped) streak++;
  return streak;
}

export function bestStreak(weeks: ReadonlySet<WeekKey>): number {
  let best = 0;
  let run = 0;
  let prev: WeekKey | null = null;
  for (const w of [...weeks].sort()) {
    run = prev !== null && addWeeks(prev, 1) === w ? run + 1 : 1;
    best = Math.max(best, run);
    prev = w;
  }
  return best;
}
