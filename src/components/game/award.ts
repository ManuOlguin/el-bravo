import type { Who } from "@/src/components/ui";

/** `points`: 0 es "de honor"; `null`, la temporada no muestra cuánto da. */
export type AwardData = { name: string; description: string; points: number | null };
/** `value` ya formateado: "19 días". Sin `href` (cuenta eliminada) el nombre no es un link. */
export type AwardWinner = { who: Who; value: string; href?: string };

/** Lo que va en la ficha dorada. `null`: sin número. */
export const awardBadge = ({ points }: Pick<AwardData, "points">) => (points ? `+${points}` : null);

/** La línea de abajo del nombre. En los resultados se aclara que no dio puntos. */
export function awardDescription({ description, points }: AwardData, results = false): string {
  if (points !== 0) return description;
  return `${description.replace(/\.$/, "")}. ${results ? "De honor, sin puntos" : "De honor"}`;
}
