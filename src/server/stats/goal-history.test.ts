import { describe, expect, it } from "vitest";
import { weekKeyOfLocalDate } from "@/src/lib/time";
import { GOAL_EPOCH, fallbackHistory, goalForWeek } from "./goal-history";

const history = [
  { effectiveFrom: GOAL_EPOCH, goal: 3 },
  { effectiveFrom: "2026-12-07", goal: 5 },
  { effectiveFrom: "2026-12-28", goal: 2 },
];

describe("goalForWeek", () => {
  it("cada semana usa el objetivo que valía ese lunes", () => {
    expect(goalForWeek(history, "2026-11-30")).toBe(3);
    expect(goalForWeek(history, "2026-12-07")).toBe(5);
    expect(goalForWeek(history, "2026-12-21")).toBe(5);
    expect(goalForWeek(history, "2026-12-28")).toBe(2);
    expect(goalForWeek(history, "2027-06-07")).toBe(2);
  });
  it("no depende del orden en que llegan las filas", () => expect(goalForWeek([...history].reverse(), "2026-12-14")).toBe(5));
  it("antes de la primera fila vale la más vieja", () => expect(goalForWeek([{ effectiveFrom: "2026-12-28", goal: 4 }], "2026-12-07")).toBe(4));
  it("sin historial, el objetivo por defecto", () => expect(goalForWeek([], "2026-12-28")).toBe(3));
  it("nunca baja de 1", () => expect(goalForWeek(fallbackHistory(0), "2026-12-28")).toBe(1));
  it("GOAL_EPOCH es un lunes", () => expect(weekKeyOfLocalDate(GOAL_EPOCH)).toBe(GOAL_EPOCH));
});
