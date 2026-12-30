import { describe, expect, it } from "vitest";
import { averageMinutes, consistency, cutWeek, cutsWeeks, dayHeight, didNotScore, goalPath, weekColumns, weekState, weekTitle, weeksSinceMet, weeksWithHistory, type GoalWeek } from "./weeks";

const week = (weekKey: string, total: number, current = false, goal = 3): GoalWeek => ({
  weekKey,
  goal,
  done: Math.min(total, goal),
  extra: Math.max(0, total - goal),
  days: total,
  current,
});

describe("weekState", () => {
  it("distingue cumplida, a medias, sin entrenar y en curso", () => {
    expect(weekState(week("2026-12-14", 4))).toBe("met");
    expect(weekState(week("2026-12-14", 2))).toBe("partial");
    expect(weekState(week("2026-12-14", 0))).toBe("none");
    expect(weekState(week("2026-12-21", 0, true))).toBe("current");
    expect(weekState(week("2026-12-21", 3, true))).toBe("met");
  });
});

describe("la semana del registro sin cumplir", () => {
  const first = { ...week("2026-12-07", 2), skipped: true as const };
  const weeks = [first, week("2026-12-14", 3), week("2026-12-21", 1, true)];
  it("no es cumplida ni sin cumplir, y muestra los días que hubo", () => {
    expect(weekState(first)).toBe("skipped");
    expect(weekColumns(weeks)[0]).toMatchObject({ days: 2, missing: 0, state: "skipped" });
  });
  it("no entra en las cuentas", () => {
    expect(consistency(weeks)).toEqual(consistency(weeks.slice(1)));
    expect(weeksSinceMet([first, week("2026-12-14", 1), week("2026-12-21", 0, true)])).toBe(1);
    expect(weeksSinceMet([first, week("2026-12-14", 0, true)])).toBe(0);
  });
});

describe("weekColumns", () => {
  it("con dos semanas completa a la derecha hasta 12, sin inventar días", () => {
    const cols = weekColumns([week("2026-12-14", 4), week("2026-12-21", 1, true)]);
    expect(cols).toHaveLength(12);
    expect(cols[0]).toEqual({ weekKey: "2026-12-14", goal: 3, days: 4, missing: 0, state: "met" });
    expect(cols[1]).toEqual({ weekKey: "2026-12-21", goal: 3, days: 1, missing: 2, state: "current" });
    expect(cols[2]).toEqual({ weekKey: "2026-12-28", goal: 3, days: 0, missing: 0, state: "future" });
  });
  it("con más historia muestra las últimas", () => {
    const cols = weekColumns([week("2026-12-07", 1), week("2026-12-14", 2), week("2026-12-21", 3, true)], 2);
    expect(cols.map((c) => c.weekKey)).toEqual(["2026-12-14", "2026-12-21"]);
  });
  it("una semana cerrada sin llegar no pide días que ya no se pueden hacer", () => {
    expect(weekColumns([week("2026-12-14", 0), week("2026-12-21", 0, true)]).slice(0, 2)).toMatchObject([{ days: 0, missing: 0, state: "none" }, { days: 0, missing: 3, state: "current" }]);
  });
  it("antes del corte: dibuja los días, y lo cumplido y lo que falta los decide la cuenta de la app", () => {
    // Doble turno: tres entrenamientos en dos días cumplieron; dos en un día dejan uno por hacer.
    const cols = weekColumns([{ ...week("2026-12-14", 3), days: 2 }, { ...week("2026-12-21", 2, true), days: 1 }]);
    expect(cols.slice(0, 2)).toMatchObject([{ days: 2, state: "met" }, { days: 1, missing: 1, state: "current" }]);
  });
  it("un período que ya terminó no completa con semanas que no llegaron", () => {
    expect(weekColumns([week("2026-10-05", 3), week("2026-10-12", 1)]).map((c) => c.state)).toEqual(["met", "partial"]);
  });
  it("sin historia no dibuja nada", () => expect(weekColumns([])).toEqual([]));
});

describe("goalPath", () => {
  const cols = (...goals: number[]) => goals.map((goal) => ({ goal }));
  it("un objetivo parejo es una línea sola", () => expect(goalPath(cols(3, 3, 3), 4.7)).toBe("M0 1.7H3"));
  it("si cambió, hace un escalón en esa semana", () => expect(goalPath(cols(2, 2, 3), 4)).toBe("M0 2H2V1H3"));
  it("sin semanas no hay línea", () => expect(goalPath([], 4)).toBe(""));
});

describe("dayHeight", () => {
  it("con siete días en una semana el cuadradito se achica, pero no menos de 13 px", () => {
    expect(dayHeight(3)).toBeGreaterThan(20);
    expect(dayHeight(4)).toBeGreaterThan(20);
    expect(dayHeight(7)).toBeGreaterThanOrEqual(13);
    expect(dayHeight(7)).toBeLessThan(dayHeight(4));
  });
});

it("consistency suma días, extras y porcentaje", () => {
  expect(consistency([week("2026-12-07", 4), week("2026-12-14", 2)])).toEqual({ weeks: 2, met: 1, done: 5, expected: 6, extra: 1, percent: 83 });
  expect(consistency([])).toEqual({ weeks: 0, met: 0, done: 0, expected: 0, extra: 0, percent: 0 });
});

it("consistency cuenta la semana en curso solo cuando se cumple, como el perfil", () => {
  const done = [week("2026-12-07", 3), week("2026-12-14", 3)];
  expect(consistency([...done, week("2026-12-21", 1, true)])).toMatchObject({ weeks: 2, met: 2 });
  expect(consistency([...done, week("2026-12-21", 3, true)])).toMatchObject({ weeks: 3, met: 3 });
  expect(consistency([...done, week("2026-12-21", 1)])).toMatchObject({ weeks: 3, met: 2 });
  expect(consistency([week("2026-12-21", 1, true)])).toMatchObject({ weeks: 0, met: 0 });
});

it("weeksSinceMet ignora la semana en curso", () => {
  expect(weeksSinceMet([week("2026-11-30", 3), week("2026-12-07", 1), week("2026-12-14", 0), week("2026-12-21", 0, true)])).toBe(2);
  expect(weeksSinceMet([week("2026-12-14", 3), week("2026-12-21", 0, true)])).toBe(0);
});

it("weeksWithHistory saca las semanas anteriores al primer entrenamiento", () => {
  const weekly = [
    { weekKey: "2026-12-07", workouts: 0, minutes: 0 },
    { weekKey: "2026-12-14", workouts: 1, minutes: 60 },
    { weekKey: "2026-12-21", workouts: 0, minutes: 0 },
  ];
  const weeks = weeksWithHistory({ weekly, goalProgress: [week("2026-12-14", 1), week("2026-12-21", 0, true)] });
  expect(weeks).toHaveLength(2);
  expect(averageMinutes(weeks)).toBe(30);
  expect(averageMinutes([])).toBe(0);
});

it("weekTitle", () => {
  expect(weekTitle("2026-12-21", "2026-12-21")).toBe("Esta semana");
  expect(weekTitle("2026-12-14", "2026-12-21")).toBe("14 al 20 dic");
  expect(weekTitle("2026-11-30", "2026-12-21")).toBe("30 nov al 6 dic");
  expect(weekTitle("2026-11-30", "2026-12-21", { from: "2026-12-02", to: "2026-12-06" })).toBe("2 al 6 dic");
  expect(weekTitle("2026-12-21", "2026-12-21", { from: "2026-12-23", to: "2026-12-23" })).toBe("23 dic");
});

it("didNotScore solo marca cuando había temporada y no sumó en ninguna", () => {
  expect(didNotScore([])).toBe(false);
  expect(didNotScore([{ points: 0 }])).toBe(true);
  expect(didNotScore([{ points: 0 }, { points: 12 }])).toBe(false);
});

describe("semanas cortadas por el período", () => {
  const today = "2026-12-23"; // miércoles
  it("la primera y la última pueden entrar a medias", () => {
    const period = { from: "2026-12-02", to: "2026-12-15" };
    expect(cutWeek("2026-11-30", period, today)).toEqual({ from: "2026-12-02", to: "2026-12-06" });
    expect(cutWeek("2026-12-07", period, today)).toBeNull();
    expect(cutWeek("2026-12-14", period, today)).toEqual({ from: "2026-12-14", to: "2026-12-15" });
    expect(cutsWeeks(period, today)).toBe(true);
  });
  it("terminar hoy no corta la semana en curso: lo que falta todavía no llegó", () => {
    expect(cutWeek("2026-12-21", { from: "2026-12-14", to: today }, today)).toBeNull();
    expect(cutWeek("2026-12-21", { from: "2026-12-14", to: "2026-12-22" }, today)).toEqual({ from: "2026-12-21", to: "2026-12-22" });
    expect(cutsWeeks({ from: "2026-12-14", to: today }, today)).toBe(false);
    expect(cutsWeeks({ from: "2026-12-07", to: "2026-12-27" }, today)).toBe(false);
  });
});
