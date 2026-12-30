import type { StandingData } from "./types";

export type PlaceView = { kind: "medal" | "number"; rank: number } | { kind: "hidden" } | { kind: "none" };
export type PointsView = { kind: "number"; points: number } | { kind: "hidden" } | { kind: "none" };
export type StandingView = { place: PlaceView; points: PointsView; tag: "Se fue" | "Descalificado" | null };

/** Qué se ve en la fila. `null` en quien compite es "tapado"; en quien ya no compite, no se muestra nada. */
export function standingView({ state, rank, points }: Pick<StandingData, "state" | "rank" | "points">, { showRank = true, medals = true }: { showRank?: boolean; medals?: boolean } = {}): StandingView {
  if (state !== "active")
    return {
      place: { kind: "none" },
      points: state === "left" && points !== null ? { kind: "number", points } : { kind: "none" },
      tag: state === "left" ? "Se fue" : "Descalificado",
    };
  return {
    place: !showRank ? { kind: "none" } : rank === null ? { kind: "hidden" } : { kind: medals && rank <= 3 ? "medal" : "number", rank },
    points: points === null ? { kind: "hidden" } : { kind: "number", points },
    tag: null,
  };
}

/** Debajo de los puntos de quien tenés arriba. */
export const gapLabel = (gap: number) => (gap === 0 ? "empate" : `a ${gap}`);

export const changeLabel = (change: number) => (change > 0 ? `Subió ${change}` : `Bajó ${-change}`);
