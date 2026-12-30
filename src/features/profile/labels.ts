/** Textos cortos de los perfiles. Puro. */
import { formatInt } from "@/src/features/stats/format";

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** `null` si el modo de la temporada tapa alguno de los dos. */
export function gapLine(mine: number | null, theirs: number | null): string | null {
  if (mine === null || theirs === null) return null;
  const d = theirs - mine;
  if (d === 0) return "Van iguales";
  return d > 0 ? `Te lleva ${count(d, "punto", "puntos")}` : `Le llevás ${count(-d, "punto", "puntos")}`;
}

export function relationLine(r: { isFollowing: boolean; followsMe: boolean }): string | null {
  if (!r.followsMe) return null;
  return r.isFollowing ? "Se siguen" : "Te sigue";
}

/** "agosto de 2026". Solo desde el servidor. */
export const monthYear = (d: Date, tz: string) => new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: tz }).format(d);

/** "Sofi", "Sofi y Tomi", "Sofi, Tomi y 4 más". `names` son los que se conocen, lo más reciente primero; `count`, el total. */
export function mutualLine(m: { count: number; names: string[] }): string | null {
  const shown = m.names.slice(0, 2).map(firstName);
  if (m.count === 0 || shown.length === 0) return null;
  const rest = m.count - shown.length;
  return rest > 0 ? `${shown.join(", ")} y ${rest} más` : shown.join(" y ");
}

/**
 * "45 min", "7 h 20 min", "221 h": el tiempo entrenado de siempre. Desde diez horas, solo las completas: redondear
 * para arriba diría horas que no entrenó. El espacio entre número y unidad no corta.
 */
export function trainedTime(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), Math.floor(minutes % 60)];
  if (h === 0) return `${m}\u00a0min`;
  return h < 10 && m > 0 ? `${h}\u00a0h ${m}\u00a0min` : `${formatInt(h)}\u00a0h`;
}
