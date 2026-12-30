import type { WeekMark } from "./types";

export type DayState = "trained" | "rest" | "today" | "today-done" | "future";
/** `count`: entrenamientos de ese día; con dos o más se ve el número. */
export type DayView = { letter: string; name: string; state: DayState; count?: number };

const DAYS = [["L", "Lunes"], ["M", "Martes"], ["M", "Miércoles"], ["J", "Jueves"], ["V", "Viernes"], ["S", "Sábado"], ["D", "Domingo"]] as const;

const READING: Record<DayState, string> = {
  trained: "entrenaste",
  rest: "no entrenaste",
  today: "es hoy, falta entrenar",
  "today-done": "es hoy, ya entrenaste",
  future: "todavía no llega",
};

/** Los siete días de lunes a domingo, con lo que hoy recibe `WeekProgress`. Las fechas son `YYYY-MM-DD` locales. */
export function weekDaysView(days: { date: string; count: number }[], today: string): DayView[] {
  return days.map(({ date, count }, i) => {
    const done = count > 0;
    const state: DayState = date === today ? (done ? "today-done" : "today") : done ? "trained" : date < today ? "rest" : "future";
    return { letter: DAYS[i][0], name: DAYS[i][1], state, count };
  });
}

export const dayLabel = (d: DayView) => `${d.name}: ${READING[d.state]}${(d.count ?? 0) > 1 ? ` ${d.count} veces` : ""}`;

export const weekTicksLabel = (days: number, of: number) => `${days} de ${of} días esta semana`;

export const streakLabel = (streak: number) => (streak === 1 ? "semana seguida" : "semanas seguidas");

/**
 * De `ViewRow.weeksMet` a las marcas de la tira. `weeksMet` trae una entrada por semana empezada:
 * la última es la que está en curso, salvo que la temporada haya terminado (`closed`).
 */
export function weekMarks({ weeksMet, totalWeeks, closed = false }: { weeksMet: boolean[]; totalWeeks: number; closed?: boolean }): WeekMark[] {
  return Array.from({ length: Math.max(totalWeeks, weeksMet.length) }, (_, i) => {
    if (i >= weeksMet.length) return "future";
    if (weeksMet[i]) return "met";
    return i === weeksMet.length - 1 && !closed ? "current" : "missed";
  });
}

export const MARK_LABEL: Record<WeekMark, string> = { met: "cumplida", missed: "no cumplida", current: "en curso", future: "por venir" };

export const weekStripLabel = (weeks: WeekMark[]) => `Semanas: ${weeks.map((w, i) => `${i + 1}, ${MARK_LABEL[w]}`).join("; ")}`;
