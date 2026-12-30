/** Quién ganó, en una frase. Puro. */
import type { Who } from "@/src/components/ui/who";
import { plural } from "@/src/lib/plural";

type Winner = { who: Who; points: number };

/** Una cuenta eliminada llega sin iniciales y no tiene nombre de pila. */
const shortName = (who: Who) => (who.you ? "vos" : who.initials ? who.name.split(" ")[0] : who.name);

function names(winners: Winner[]): string {
  const list = [...winners].sort((a, b) => Number(!!b.who.you) - Number(!!a.who.you)).map((w) => shortName(w.who));
  return list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} y ${list[list.length - 1]}`;
}

/** Los del primer puesto. Con 0 puntos comparten el puesto, pero no ganó nadie. */
export function winnersOf(rows: { who: Who; rank: number | null; points: number | null }[]): Winner[] {
  return rows.flatMap((r) => (r.rank === 1 && r.points ? [{ who: r.who, points: r.points }] : []));
}

/** "Nacho ganó con 512 puntos". Null si no ganó nadie. */
export function winnersTitle(winners: Winner[]): string | null {
  if (!winners.length) return null;
  const points = plural(winners[0].points, "punto", "puntos");
  if (winners.length === 1 && winners[0].who.you) return `Ganaste con ${points}`;
  const who = names(winners);
  return `${who[0].toLocaleUpperCase("es-AR")}${who.slice(1)} ${winners.length > 1 ? "ganaron" : "ganó"} con ${points}`;
}

/** "ganó Nacho", para seguir una línea. */
export function wonBy(winners: Winner[]): string {
  if (!winners.length) return "nadie sumó puntos";
  if (winners.length === 1) return winners[0].who.you ? "ganaste vos" : `ganó ${names(winners)}`;
  return `ganaron ${names(winners)}`;
}
