/** Los números del grupo entero en una temporada. Puro: de dónde salen las filas y si se pueden ver lo decide quien llama. */
import { categoryLabel } from "@/src/server/activities/category-label";
import { plural } from "@/src/lib/plural";
import { formatHours, WEEKDAY_NAMES, weekdayIndex, weekLabel } from "./format";

export type SeasonStats = {
  participants: number;
  daysTrained: number; // días entrenados (que sumaron) de todos
  activities: number;
  minutes: number;
  topCategory: { name: string; count: number } | null;
  topWeekday: { index: number; days: number } | null; // 0 = lunes
  bestWeek: { weekKey: string; days: number } | null;
};

/** Un entrenamiento que sumó. `day`: su fecha local. */
export type StatsEntry = { userId: string; weekKey: string; day: string; activity: Parameters<typeof categoryLabel>[0] | null };

function maxBy<K>(m: Map<K, number>, tieBreak: (a: K, b: K) => number): [K, number] | null {
  let best: [K, number] | null = null;
  for (const [k, v] of m) if (!best || v > best[1] || (v === best[1] && tieBreak(k, best[0]) < 0)) best = [k, v];
  return best;
}

/** `people`: quienes compiten. Ni quien se fue ni un descalificado cuentan. */
export function seasonStats(people: { userId: string; days: number; activities: number; minutes: number }[], entries: StatsEntry[]): SeasonStats | null {
  if (!people.length) return null;
  const playing = new Set(people.map((p) => p.userId));
  const weekday = new Map<number, number>();
  const week = new Map<string, number>();
  const byCategory = new Map<string, number>();
  const seen = new Set<string>();
  const add = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const e of entries) {
    if (!playing.has(e.userId)) continue;
    if (e.activity) add(byCategory, categoryLabel(e.activity));
    const key = `${e.userId}|${e.day}`;
    if (seen.has(key)) continue;
    seen.add(key);
    add(weekday, weekdayIndex(e.day));
    add(week, e.weekKey);
  }
  const cat = maxBy(byCategory, (a, b) => a.localeCompare(b));
  const wd = maxBy(weekday, (a, b) => a - b);
  const bw = maxBy(week, (a, b) => a.localeCompare(b));
  return {
    participants: people.length,
    daysTrained: people.reduce((s, n) => s + n.days, 0),
    activities: people.reduce((s, n) => s + n.activities, 0),
    minutes: people.reduce((s, n) => s + n.minutes, 0),
    topCategory: cat ? { name: cat[0], count: cat[1] } : null,
    topWeekday: wd ? { index: wd[0], days: wd[1] } : null,
    bestWeek: bw ? { weekKey: bw[0], days: bw[1] } : null,
  };
}

const NUMBER = new Intl.NumberFormat("es-AR");

/** Con lo que abre la entrega: cuánto duró, cuántos fueron y cuánto entrenaron. */
export function openingFacts(weeks: number, stats: SeasonStats): { value: string; label: string }[] {
  const facts: [number | string, string, string][] = [
    [weeks, "semana", "semanas"],
    [stats.participants, "persona", "personas"],
    [stats.activities, "entrenamiento", "entrenamientos"],
    [formatHours(stats.minutes), "hora", "horas"],
  ];
  return facts.map(([n, one, many]) => ({ value: typeof n === "number" ? NUMBER.format(n) : n, label: String(n) === "1" ? one : many }));
}

export type GroupCell = { key: "days" | "workouts" | "hours" | "category" | "weekday" | "week"; label: string; value: string; hint?: string; text?: boolean };

/** Seis cifras del grupo entero. `text`: el valor es una palabra. */
export function groupCells({ topCategory, topWeekday, bestWeek, ...stats }: SeasonStats): GroupCell[] {
  return [
    { key: "days", label: "Días entrenados", value: NUMBER.format(stats.daysTrained), hint: `entre ${plural(stats.participants, "persona", "personas")}` },
    { key: "workouts", label: "Entrenamientos", value: NUMBER.format(stats.activities) },
    { key: "hours", label: "Horas", value: formatHours(stats.minutes), hint: "entrenadas en total" },
    { key: "category", label: "La más popular", value: topCategory?.name ?? "—", hint: topCategory ? plural(topCategory.count, "entrenamiento", "entrenamientos") : undefined, text: true },
    { key: "weekday", label: "Día más activo", value: topWeekday ? WEEKDAY_NAMES[topWeekday.index] : "—", hint: topWeekday ? plural(topWeekday.days, "día entrenado", "días entrenados") : undefined, text: true },
    { key: "week", label: "Mejor semana", value: bestWeek ? String(bestWeek.days) : "—", hint: bestWeek ? `${bestWeek.days === 1 ? "día entrenado" : "días entrenados"} la ${weekLabel(bestWeek.weekKey)}` : undefined },
  ];
}
