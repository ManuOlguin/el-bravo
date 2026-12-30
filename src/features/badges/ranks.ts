/** Rangos de las insignias: cómo se llaman, cuánto falta y en qué orden van. En la base, el rango es el nivel. Puro. */
import { shortDate } from "@/src/features/stats/weeks";
import { localDateOf } from "@/src/lib/time";
import type { UserBadgeView } from "@/src/server/badges/types";

export const RANKS = ["Sin ganar", "Bronce", "Plata", "Oro", "Platino"] as const;
export const TOP_RANK = 4;
/** Cuántas entran en el perfil. */
export const PROFILE_BADGES = 9;

export const rankName = (level: number): string => RANKS[Math.min(Math.max(0, level), TOP_RANK)];

type Ranked = Pick<UserBadgeView, "code" | "level" | "progress" | "nextThreshold" | "levels">;

/** Desde dónde se cuenta lo que falta: el umbral del rango que ya tiene. */
export const rankFloor = (b: Pick<Ranked, "level" | "levels">) => b.levels?.find((l) => l.level === b.level)?.threshold ?? 0;

/** Cuánto recorrió hacia el rango que sigue, de 0 a 1. En el más alto, 1. */
export const stretch = (b: Omit<Ranked, "code">): number => part(b.progress, rankFloor(b), b.nextThreshold);

/** Lo mismo, con los números sueltos. */
export function part(progress: number, floor: number, next: number | null): number {
  if (next === null) return 1;
  return next > floor ? Math.min(1, Math.max(0, (progress - floor) / (next - floor))) : 0;
}

/**
 * De mayor a menor rango. Con el mismo, primero la que está más cerca de subir. Las que no se ganaron van al final:
 * las empezadas y después las que no se tocaron, en el orden del catálogo.
 */
export function byRank<T extends Ranked>(badges: T[]): T[] {
  return [...badges].sort((a, b) => b.level - a.level || stretch(b) - stretch(a) || b.progress - a.progress);
}

/** Hay quien no quiere mostrarse: esta no va adelante en el perfil. */
const SHY = "FOTO_O_NO_PASO";

/** Las del perfil: las mejores que ganó y, si sobra lugar, las empezadas que están más cerca del Bronce. */
export function profileBadges<T extends Ranked>(badges: T[]): T[] {
  const shyLast = (list: T[]) => [...list.filter((b) => b.code !== SHY), ...list.filter((b) => b.code === SHY)];
  const sorted = byRank(badges);
  return [...shyLast(sorted.filter((b) => b.level > 0)), ...shyLast(sorted.filter((b) => b.level === 0 && b.progress > 0))].slice(0, PROFILE_BADGES);
}

/** La que está más cerca del primer Bronce, para quien todavía no ganó ninguna. */
export function nextBadge<T extends Ranked>(badges: T[]): T | null {
  return byRank(badges.filter((b) => b.nextThreshold !== null && b.code !== SHY))[0] ?? null;
}

const SHORT = new Set(["El", "La", "Los", "Las", "De", "Al", "A"]);

/** El artículo no queda solo en un renglón: "El Persistente" va junto, y "Lunes sin Excusas" se puede partir. */
export function nameParts(name: string): { glued: string; rest: string } {
  const [first, second, ...rest] = name.split(" ");
  if (!second || !SHORT.has(first)) return { glued: "", rest: name };
  return { glued: `${first} ${second}`, rest: rest.join(" ") };
}

/** "18 sep", y con el año si no es este. */
export function rankDate(at: Date, tz: string, now: Date = new Date()): string {
  const date = localDateOf(at, tz);
  const year = date.slice(0, 4);
  return year === localDateOf(now, tz).slice(0, 4) ? shortDate(date) : `${shortDate(date)} ${year}`;
}
