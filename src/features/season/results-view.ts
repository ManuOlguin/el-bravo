import type { AwardCardProps, PodiumEntry } from "@/src/components/game";
import { formatAwardValue } from "./award-format";
import type { Board } from "./board";
import type { SeasonAwardView } from "./results-data";
import type { OpenedBy } from "./types";
import { awardRules } from "./rules-text";

/** Los tres primeros, con el nombre de pila: entero no entra en el escalón. Sin puntos a la vista no hay podio. */
export function podiumEntries(board: Board): PodiumEntry[] {
  return board.rows.slice(0, 3).flatMap((r) => (r.rank === null || r.points === null ? [] : [{ who: { ...r.who, name: r.shortName }, hasProfile: r.hasProfile, rank: r.rank, points: r.points }]));
}

/** Arriba de la vista previa. Sin saber quién los abrió (una cerrada antes de que se guardara) no se le atribuye a nadie. */
export const openedNote = (by: OpenedBy | null) =>
  `Todavía no se publicaron.${by ? ` El grupo ve que ${by.you ? "los abriste" : `${by.gone ? "un admin" : by.name} los abrió`}.` : ""}`;

/** En la actividad del grupo. */
export const openedLine = (by: OpenedBy) => `${by.you ? "Viste" : `${by.gone ? "Un admin" : by.name} vio`} los resultados para preparar la entrega.`;

/** Lo que dibuja `AwardCard`. Una cuenta eliminada va sin link. */
export function awardProps(award: SeasonAwardView, links = true): Pick<AwardCardProps, "award" | "winners"> {
  const [rule] = awardRules([award]);
  return {
    award: rule,
    winners: award.winners.map((w) => ({ who: w.who, value: formatAwardValue(award.awardType, w.value), href: links && w.hasProfile ? `/u/${w.who.id}` : undefined })),
  };
}
