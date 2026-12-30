/** Cuentas de Stats que salen de `UserStats`. Puras: sin base y sin zona del proceso. */
import { addDays, addWeeks, weekKeyOfLocalDate, type LocalDate, type WeekKey } from "@/src/lib/time";
import type { DateRange, UserStats } from "@/src/server/stats";
import { countedWeeks } from "@/src/server/stats/week";

/** Escritos acá y no con `Intl`: Node y el navegador abrevian distinto ("sep" y "sept") y la hidratación falla. */
export const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const monthOf = (d: LocalDate) => Number(d.slice(5, 7)) - 1;
export const monthName = (d: LocalDate) => MONTH_NAMES[monthOf(d)];
/** "14 dic" */
export const shortDate = (d: LocalDate) => `${Number(d.slice(8))} ${MONTHS[monthOf(d)]}`;

export type GoalWeek = UserStats["goalProgress"][number];
/** `skipped`: la semana del registro sin cumplir. */
export type WeekState = "met" | "partial" | "none" | "current" | "skipped" | "future";
/** Una columna de "¿Venís cumpliendo?". `missing`: lo que falta de la semana en curso. */
export type WeekColumn = { weekKey: WeekKey; goal: number; days: number; missing: number; state: WeekState };

/** `done` viene topeado en el objetivo; lo de más está en `extra`. */
export const weekTotal = (w: Pick<GoalWeek, "done" | "extra">) => w.done + w.extra;

export function weekState(w: GoalWeek): Exclude<WeekState, "future"> {
  if (w.done >= w.goal) return "met";
  if (w.current) return "current";
  if (w.skipped) return "skipped";
  return weekTotal(w) > 0 ? "partial" : "none";
}

/** Las últimas `count` semanas. Con menos historia, completa a la derecha con las que todavía no llegan; si la última ya terminó, no hay nada que completar. */
export function weekColumns(weeks: GoalWeek[], count = 12): WeekColumn[] {
  const shown = weeks.slice(-count).map((w): WeekColumn => {
    const state = weekState(w);
    return { weekKey: w.weekKey, goal: w.goal, days: w.days, missing: state === "current" ? w.goal - weekTotal(w) : 0, state };
  });
  while (weeks[weeks.length - 1]?.current && shown.length < count) {
    const last = shown[shown.length - 1];
    shown.push({ weekKey: addWeeks(last.weekKey, 1), goal: last.goal, days: 0, missing: 0, state: "future" });
  }
  return shown;
}

/** Lo que ocupa un día, con su separación. Entra una semana de siete sin que el cuadradito baje de 13 px. */
export const dayHeight = (maxDays: number) => Math.max(16, Math.min(28, Math.round(124 / (maxDays + 0.7))));

/** La línea del objetivo, en columnas (x) y días (y, desde `top` hacia abajo). Si el objetivo cambió, hace un escalón. */
export function goalPath(columns: { goal: number }[], top: number): string {
  const y = (goal: number) => Number((top - goal).toFixed(2));
  return columns.reduce((path, c, i) => {
    if (i > 0 && columns[i - 1].goal === c.goal) return path.replace(/H\d+$/, `H${i + 1}`);
    return `${path}${i === 0 ? "M0 " : "V"}${y(c.goal)}H${i + 1}`;
  }, "");
}

/** `weeks`: las que cuentan para "semanas cumplidas", igual que en el perfil (`countedWeeks`). */
export type Consistency = { weeks: number; met: number; done: number; expected: number; extra: number; percent: number };

export function consistency(all: GoalWeek[]): Consistency {
  const weeks = all.filter((w) => !w.skipped);
  const done = weeks.reduce((n, w) => n + w.done, 0);
  const expected = weeks.reduce((n, w) => n + w.goal, 0);
  return {
    weeks: countedWeeks(weeks),
    met: weeks.filter((w) => w.done >= w.goal).length,
    done,
    expected,
    extra: weeks.reduce((n, w) => n + w.extra, 0),
    percent: expected ? Math.round((done / expected) * 100) : 0,
  };
}

/** Semanas cerradas desde la última cumplida. La semana en curso y la del registro sin cumplir no cuentan. */
export function weeksSinceMet(weeks: GoalWeek[]): number {
  let n = 0;
  for (const w of [...weeks].reverse()) {
    if (w.current || w.skipped) continue;
    if (w.done >= w.goal) break;
    n++;
  }
  return n;
}

export type WeekMinutes = { weekKey: WeekKey; workouts: number; minutes: number };

/** `weekly` del servidor trae un mínimo de 12 semanas: acá se sacan las anteriores al primer entrenamiento. */
export function weeksWithHistory(stats: Pick<UserStats, "weekly" | "goalProgress">): WeekMinutes[] {
  const first = stats.goalProgress[0]?.weekKey;
  return first ? stats.weekly.filter((w) => w.weekKey >= first) : [];
}

export function averageMinutes(weeks: WeekMinutes[]): number {
  return weeks.length ? weeks.reduce((n, w) => n + w.minutes, 0) / weeks.length : 0;
}

/** Los días de esa semana que entran en el período, si no entra completa. Los que todavía no llegaron no cuentan como afuera. */
export function cutWeek(weekKey: WeekKey, period: DateRange, today: LocalDate): DateRange | null {
  const end = addDays(weekKey, 6);
  const lastDay = end > today ? today : end;
  if (period.from <= weekKey && period.to >= lastDay) return null;
  return { from: period.from > weekKey ? period.from : weekKey, to: period.to < end ? period.to : end };
}

/** El período empieza o termina a mitad de una semana. */
export const cutsWeeks = (period: DateRange, today: LocalDate) =>
  [period.from, period.to].some((d) => cutWeek(weekKeyOfLocalDate(d), period, today) !== null);

/** "Esta semana", "14 al 20 dic" o "30 nov al 6 dic". Con `cut`, los días de esa semana que entran en el período. */
export function weekTitle(weekKey: WeekKey, current: WeekKey, cut: DateRange | null = null): string {
  if (weekKey === current && !cut) return "Esta semana";
  const { from, to } = cut ?? { from: weekKey, to: addDays(weekKey, 6) };
  if (from === to) return shortDate(from);
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : shortDate(from);
  return `${start} al ${shortDate(to)}`;
}

/** Contó para alguna temporada y en ninguna sumó. Sin temporada no se marca nada. */
export function didNotScore(points: { points: number }[]): boolean {
  return points.length > 0 && points.every((p) => p.points === 0);
}
