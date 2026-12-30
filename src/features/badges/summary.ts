/** Cuánto lleva una insignia y cuánto le falta, en palabras. Puro. */
import { formatInt } from "@/src/features/stats/format";
import { plural } from "@/src/lib/plural";
import type { BadgeChange, UserBadgeView } from "@/src/server/badges/types";
import { rankName } from "./ranks";

export function missingFor(b: Pick<UserBadgeView, "progress" | "nextThreshold">): number {
  return b.nextThreshold === null ? 0 : Math.max(0, b.nextThreshold - b.progress);
}

/** "1 serie", "2.702 min". Sin unidad conocida, solo el número. */
export function amount(n: number, unit: UserBadgeView["unit"]): string {
  return unit ? plural(n, unit.one, unit.many) : formatInt(n);
}

/** "Faltan 95 min para ganarla", "Faltan 2 semanas para Platino". `null` en el rango más alto. */
export function missingLine(c: Pick<BadgeChange, "levelAfter" | "progressAfter" | "nextThreshold" | "unit">): string | null {
  if (c.nextThreshold === null) return null;
  const missing = Math.max(0, c.nextThreshold - c.progressAfter);
  return `${missing === 1 ? "Falta" : "Faltan"} ${amount(missing, c.unit)} para ${c.levelAfter > 0 ? rankName(c.levelAfter + 1) : "ganarla"}`;
}
