import { describe, expect, it } from "vitest";
import type { Who } from "@/src/components/ui/who";
import { changeLabel, gapLabel, standingView } from "./standing";
import type { StandingData, StandingState } from "./types";

const active = { state: "active", rank: 2, points: 410 } as const;

describe("standingView", () => {
  it("con todo a la vista: medalla hasta el tercero y número después", () => {
    expect(standingView(active)).toEqual({ place: { kind: "medal", rank: 2 }, points: { kind: "number", points: 410 }, tag: null });
    expect(standingView({ ...active, rank: 4 }).place).toEqual({ kind: "number", rank: 4 });
  });
  it("sin medallas cuando el orden no es el oficial", () => {
    expect(standingView(active, { medals: false }).place).toEqual({ kind: "number", rank: 2 });
  });
  it("puesto y puntos nulos van tapados", () => {
    expect(standingView({ state: "active", rank: null, points: null })).toEqual({ place: { kind: "hidden" }, points: { kind: "hidden" }, tag: null });
  });
  it("tus puntos se ven aunque tu puesto esté tapado", () => {
    expect(standingView({ state: "active", rank: null, points: 0 }).points).toEqual({ kind: "number", points: 0 });
  });
  it("sin columna de puesto no hay medalla tapada", () => {
    expect(standingView({ state: "active", rank: null, points: null }, { showRank: false }).place).toEqual({ kind: "none" });
  });
  it("quien se fue conserva sus puntos si se pueden ver", () => {
    expect(standingView({ state: "left", rank: null, points: 120 })).toEqual({ place: { kind: "none" }, points: { kind: "number", points: 120 }, tag: "Se fue" });
    expect(standingView({ state: "left", rank: null, points: null }).points).toEqual({ kind: "none" });
  });
  it("a quien descalificaron no se le muestran puntos", () => {
    expect(standingView({ state: "disqualified", rank: null, points: 300 })).toEqual({ place: { kind: "none" }, points: { kind: "none" }, tag: "Descalificado" });
  });
});

it("distancia y cambio de puesto", () => {
  expect([gapLabel(110), gapLabel(0)]).toEqual(["a 110", "empate"]);
  expect([changeLabel(2), changeLabel(-1)]).toEqual(["Subió 2", "Bajó 1"]);
});

it("un `ViewRow` del contrato 5.5 sirve como fila", () => {
  type ViewRow = {
    userId: string;
    who: Who;
    hasProfile: boolean;
    state: StandingState;
    rank: number | null;
    points: number | null;
    weekDays: number;
    weeksMet: boolean[];
    totalDays: number | null;
    stats: { weeksGoalMet: number; bestStreak: number; currentStreak: number; minutes: number; activities: number } | null;
  };
  // Lo comprueba `npm run typecheck`: si el tipo de las piezas pide algo que `ViewRow` no trae, no compila.
  const fits = (row: ViewRow): StandingData => row;
  expect(fits).toBeTypeOf("function");
});
