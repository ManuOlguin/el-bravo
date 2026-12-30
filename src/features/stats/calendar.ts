/** El calendario del historial. Puro: fechas locales "AAAA-MM-DD" y meses "AAAA-MM". */
import { addDays, weekKeysBetween, type LocalDate, type WeekKey } from "@/src/lib/time";
import { monthName, shortDate } from "./weeks";

export type Month = string; // "AAAA-MM"
export const monthKey = (date: LocalDate): Month => date.slice(0, 7);

export function shiftMonth(month: Month, by: number): Month {
  const n = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}

/** Cuántos entrenamientos hay en el mes. `days`: cuántos tuvo cada día. */
export const monthTotal = (days: Record<LocalDate, number>, month: Month): number =>
  Object.entries(days).reduce((n, [date, count]) => (monthKey(date) === month ? n + count : n), 0);

/** El mes donde se ve una semana: el de su último día entrenado. */
export function monthOfWeek(days: Record<LocalDate, number>, weekKey: WeekKey): Month {
  for (let i = 6; i >= 0; i--) if (days[addDays(weekKey, i)]) return monthKey(addDays(weekKey, i));
  return monthKey(weekKey);
}

/**
 * Lo que está elegido según la dirección: `?dia=` y `?mes=`. El mes va solo si no es el que se vería igual (el del día, o el de
 * `last`: hoy, o el final del período). Lo que no existe no filtra nada.
 */
export function pickedFrom(params: { dia?: unknown; mes?: unknown }, days: Record<LocalDate, number>, last: LocalDate): { day: LocalDate | null; month: Month } {
  const day = typeof params.dia === "string" && Object.hasOwn(days, params.dia) ? params.dia : null;
  const first = Object.keys(days).reduce((min, d) => (d < min ? d : min), last);
  const valid = typeof params.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes) && params.mes >= monthKey(first) && params.mes <= monthKey(last);
  return { day, month: valid ? (params.mes as Month) : monthKey(day ?? last) };
}

/** Los lunes de todas las semanas que tocan el mes. */
export const monthWeeks = (month: Month): WeekKey[] => weekKeysBetween(`${month}-01`, addDays(`${shiftMonth(month, 1)}-01`, -1));

/** "Diciembre 2026" */
export function monthTitle(month: Month): string {
  const name = monthName(`${month}-01`);
  return `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const weekday = (date: LocalDate) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
/** "sábado 26 de diciembre" */
export const dayName = (date: LocalDate) => `${weekday(date)} ${Number(date.slice(8))} de ${monthName(date)}`;
/** "sáb 26 dic" */
export const shortDay = (date: LocalDate) => `${weekday(date).slice(0, 3)} ${shortDate(date)}`;
