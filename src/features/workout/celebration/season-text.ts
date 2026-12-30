import { joinNames } from "@/src/components/game/reactions";
import type { SeasonStandingWindow } from "../types";

/**
 * Debajo de la tabla: a quién pasaste y cuánto te lleva el de arriba. `null` si no hay nada que decir. `withDuel`: el Duelo
 * ya dibuja quién va adelante y por cuánto, y acá va solo lo que falta.
 */
export function chaseText({ passed, ahead }: Pick<SeasonStandingWindow, "passed" | "ahead">, { withDuel = false } = {}): string | null {
  const gap = ahead && ahead.gap > 0 ? `${ahead.name} te lleva ${ahead.gap}.` : null;
  if (passed.length > 0) {
    // "Pasaste a Nacho y a Maca": el "a" va con cada uno.
    const names = joinNames(withDuel ? passed.map((n) => `a ${n}`) : [`a ${joinNames(passed)}`]);
    return [`Pasaste ${names}.`, ahead ? !withDuel && gap : "Vas primero."].filter(Boolean).join(" ");
  }
  if (withDuel) return ahead && ahead.gapBefore > ahead.gap ? `Le descontaste ${ahead.gapBefore - ahead.gap}.` : null;
  return gap && `${gap} Eran ${ahead!.gapBefore}.`;
}
