/** Textos y reglas puras de la tarjeta de actividad (cliente y servidor). */
import { joinNames } from "@/src/components/game/reactions";
import { addDays, formatDuration, formatLocalDate, localDateOf, localTimeOf } from "@/src/lib/time";

/** Hasta tres, como `joinNames`; de cuatro en adelante, "Flor, Maca y 2 más". */
export const shortNames = (names: string[]): string => (names.length > 3 ? `${names[0]}, ${names[1]} y ${names.length - 2} más` : joinNames(names));

/** "Flor y Maca ya entrenaron hoy"; `null` si no entrenó nadie. */
export function trainedTodayPhrase(names: string[]): string | null {
  if (names.length === 0) return null;
  return `${shortNames(names)} ${names.length === 1 ? "ya entrenó" : "ya entrenaron"} hoy`;
}

/** "52 min, hoy 8:10" · "48 min, ayer 19:40" · "45 min, 3 nov 7:30". */
export function activityDetail(a: { startedAt: Date; durationMinutes: number }, now: Date, tz: string): string {
  const day = localDateOf(a.startedAt, tz);
  const today = localDateOf(now, tz);
  const when = day === today ? "hoy" : day === addDays(today, -1) ? "ayer" : formatLocalDate(day);
  return `${formatDuration(a.durationMinutes)}, ${when} ${localTimeOf(a.startedAt, tz).replace(/^0/, "")}`;
}
