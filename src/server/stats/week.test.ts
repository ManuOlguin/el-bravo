import { describe, expect, it } from "vitest";
import { bestStreak, countByWeek, countedWeeks, metWeeks, streakEndingAt } from "./week";

const CUT = "2026-11-09";
const goals = [{ effectiveFrom: "1970-01-05", goal: 2 }];

describe("countByWeek", () => {
  it("dos entrenamientos en un día valen 2 antes del corte y 1 después", () => {
    const n = countByWeek(["2026-11-03", "2026-11-03", "2026-11-10", "2026-11-10"], CUT);
    expect(n.get("2026-11-02")).toBe(2);
    expect(n.get("2026-11-09")).toBe(1);
  });

  it("sin corte cuenta entrenamientos siempre", () => {
    expect(countByWeek(["2026-11-10", "2026-11-10"], null).get("2026-11-09")).toBe(2);
  });
});

describe("semanas cumplidas y rachas", () => {
  it("una semana ganada con doble turno antes del corte sigue ganada", () => {
    const met = metWeeks(countByWeek(["2026-11-03", "2026-11-03", "2026-11-10", "2026-11-11"], CUT), goals);
    expect([...met].sort()).toEqual(["2026-11-02", "2026-11-09"]);
    expect(streakEndingAt(met, "2026-11-09")).toBe(2);
  });

  it("cada semana se mide con el objetivo que valía", () => {
    const history = [...goals, { effectiveFrom: "2026-11-09", goal: 3 }];
    const met = metWeeks(new Map([["2026-11-02", 2], ["2026-11-09", 2]]), history);
    expect([...met]).toEqual(["2026-11-02"]);
  });

  it("la semana en curso no corta la racha, y la mejor es la más larga", () => {
    const weeks = new Set(["2026-10-05", "2026-10-12", "2026-10-19", "2026-11-02"]);
    expect(streakEndingAt(weeks, "2026-11-09")).toBe(1);
    expect(bestStreak(weeks)).toBe(3);
    expect(bestStreak(new Set())).toBe(0);
  });
});

describe("countedWeeks: de cuántas semanas se habla en «Semanas cumplidas»", () => {
  const past = [{ done: 3, goal: 3, current: false }, { done: 3, goal: 3, current: false }];
  it("la semana en curso entra recién cuando se cumple o termina", () => {
    expect(countedWeeks([...past, { done: 0, goal: 3, current: true }])).toBe(2);
    expect(countedWeeks([...past, { done: 3, goal: 3, current: true }])).toBe(3);
    expect(countedWeeks([...past, { done: 2, goal: 3, current: false }, { done: 0, goal: 3, current: true }])).toBe(3);
  });
  it("la del registro sin cumplir no entra nunca", () => {
    expect(countedWeeks([{ done: 1, goal: 3, current: true }])).toBe(0);
    expect(countedWeeks([{ done: 1, goal: 3, current: false, skipped: true }, { done: 3, goal: 3, current: false }, { done: 0, goal: 3, current: true }])).toBe(1);
    expect(countedWeeks([])).toBe(0);
  });
});
