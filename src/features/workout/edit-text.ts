import type { ScoringEffect } from "@/src/server/scoring/types";

/** Lo que se avisa al guardar una edición: tu total en cada temporada que cambió, antes y después. */
/** Terminada y sin resultados, el total no viene: queda solo la diferencia (`viewEffect`). */
const change = (s: Pick<ScoringEffect, "totalBefore" | "totalAfter" | "rankAfter">) =>
  s.rankAfter === 0 && Math.min(s.totalBefore, s.totalAfter) === 0 ? (s.totalAfter ? `+${s.totalAfter}` : `−${s.totalBefore}`) : `${s.totalBefore} → ${s.totalAfter}`;

export function editedText(scoring: Pick<ScoringEffect, "seasonName" | "totalBefore" | "totalAfter" | "rankAfter">[]): string {
  const moved = scoring.filter((s) => s.totalBefore !== s.totalAfter);
  if (moved.length === 0) return "Cambios guardados. Tus puntos no cambian.";
  return `Cambios guardados. ${moved.map((s, i) => `${i === 0 ? "Tus puntos en" : "En"} ${s.seasonName}: ${change(s)}.`).join(" ")}`;
}
