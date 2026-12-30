/** Qué insignias se muestran primero y cuánto falta. Puro. */
import { formatInt } from "@/src/features/stats/format";
import { plural } from "@/src/lib/plural";
import { formatDate } from "@/src/lib/time";
import type { BadgeChange, UserBadgeView } from "@/src/server/badges/types";

type Badge = Pick<UserBadgeView, "code" | "level" | "progress" | "nextThreshold">;

/** Ganadas primero, de mayor a menor nivel; después las que faltan. Conserva el orden del catálogo. */
export function earnedFirst<T extends Badge>(badges: T[]): T[] {
  return [...badges].sort((a, b) => b.level - a.level);
}

/** La que está, en proporción, más cerca de subir. `null` si todas llegaron al máximo o no hay. */
export function closestBadge<T extends Badge>(badges: T[]): T | null {
  const open = badges.filter((b) => b.nextThreshold !== null && b.nextThreshold > 0);
  return open.reduce<T | null>((best, b) => (!best || b.progress / b.nextThreshold! > best.progress / best.nextThreshold! ? b : best), null);
}

export function missingFor(b: Badge): number {
  return b.nextThreshold === null ? 0 : Math.max(0, b.nextThreshold - b.progress);
}

/** "1 serie", "2.702 min". Sin unidad conocida, solo el número. */
export function amount(n: number, unit: UserBadgeView["unit"]): string {
  return unit ? plural(n, unit.one, unit.many) : formatInt(n);
}

/** "Faltan 95 min para ganarla", "Faltan 2 semanas para el nivel 4". `null` en el nivel máximo. */
export function missingLine(c: Pick<BadgeChange, "levelAfter" | "progressAfter" | "nextThreshold" | "unit">): string | null {
  if (c.nextThreshold === null) return null;
  const missing = Math.max(0, c.nextThreshold - c.progressAfter);
  return `${missing === 1 ? "Falta" : "Faltan"} ${amount(missing, c.unit)} para ${c.levelAfter > 0 ? `el nivel ${c.levelAfter + 1}` : "ganarla"}`;
}

/** Qué se lee al lado de cada nivel en el detalle: el día en que se ganó, o cuánto falta para el que sigue. */
export function levelStatus(b: Badge, level: { level: number; threshold: number; achievedAt?: Date | null }, own: boolean, tz: string): string {
  if (b.level >= level.level) return level.achievedAt ? formatDate(level.achievedAt, tz) : "Lograda";
  if (!own || level.level !== b.level + 1) return "";
  const missing = Math.max(0, level.threshold - b.progress);
  return `${missing === 1 ? "te falta" : "te faltan"} ${formatInt(missing)}`;
}
