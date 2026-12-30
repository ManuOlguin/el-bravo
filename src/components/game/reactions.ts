import type { ReactionEmoji } from "@/src/server/social/reaction-types";

export type ReactionCount = { emoji: ReactionEmoji; count: number };

export const SUGGESTED_REACTIONS: ReactionEmoji[] = ["💪", "🔥"];

export type ReactionPill = ReactionCount & { pressed: boolean; /** No entra a 320 px: el CSS la esconde y "+N" la cuenta. */ narrowHidden: boolean };
/** Cuántas fichas entran: `limit` desde 360 px de ancho, `safe` más angosto. */
export type ReactionFit = { limit: number; safe: number };
/** Un renglón, en las listas (Inicio, el grupo, la hoja de la foto). */
export const ROW_FIT: ReactionFit = { limit: 4, safe: 3 };
/** Dos renglones, en el detalle de un entrenamiento. */
export const DETAIL_FIT: ReactionFit = { limit: 10, safe: 8 };

/**
 * Las fichas que se ven, en el orden que llegan (el servidor manda la más usada primero), y cuántas quedan
 * detrás de "+N" (`more` desde 360 px, `moreNarrow` más angosto). Sin ninguna, las sugeridas, sin número.
 * La tuya siempre queda a la vista: si no entraría, ocupa el último lugar; a 320 px se esconde otra en vez de la
 * tuya. Ninguna que ya se veía cambia de lugar al tocarla.
 */
export function reactionPills({ reactions, mine, suggested, fit }: { reactions: ReactionCount[]; mine: ReactionEmoji[]; suggested: ReactionEmoji[]; fit: ReactionFit }): {
  pills: ReactionPill[];
  more: number;
  moreNarrow: number;
} {
  const isMine = (r: ReactionCount) => mine.includes(r.emoji);
  const used = reactions.filter((r) => r.count > 0);
  if (!used.length) return { pills: suggested.map((emoji) => ({ emoji, count: 0, pressed: false, narrowHidden: false })), more: 0, moreNarrow: 0 };
  /** Las primeras `n`; si ninguna es tuya, la última de ellas deja su lugar a la primera tuya. */
  const keepMine = (n: number) => {
    const first = used.slice(0, n);
    const own = used.length > n && !first.some(isMine) ? used.find(isMine) : undefined;
    return own ? [...first.slice(0, -1), own] : first;
  };
  const shown = keepMine(fit.limit);
  const narrow = keepMine(fit.safe);
  return {
    pills: shown.map((r) => ({ ...r, pressed: isMine(r), narrowHidden: !narrow.includes(r) })),
    more: used.length - shown.length,
    moreNarrow: used.length - narrow.length,
  };
}

export const reactionLabel = ({ emoji, count }: ReactionCount) => `Reaccionar con ${emoji}${count ? `, ${count}` : ""}`;

/** "Nacho, Maca y Lu" */
export const joinNames = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`);
