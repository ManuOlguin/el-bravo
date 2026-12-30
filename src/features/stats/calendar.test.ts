import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { dayName, monthOfWeek, monthTotal, monthWeeks, pickedFrom, shiftMonth, shortDay } from "./calendar";
import { WorkoutCalendar } from "./WorkoutCalendar";
import type { GoalWeek } from "./weeks";

it("shiftMonth cruza el año", () => {
  expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
});

it("monthWeeks trae los lunes de todas las semanas que tocan el mes", () => {
  expect(monthWeeks("2026-12")).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  expect(monthWeeks("2027-02")).toEqual(["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]);
  expect(monthWeeks("2026-11")).toHaveLength(6);
});

it("nombres del día", () => {
  expect(dayName("2026-12-26")).toBe("sábado 26 de diciembre");
  expect(shortDay("2026-12-26")).toBe("sáb 26 dic");
});

const DAYS = { "2026-10-01": 1, "2026-10-31": 2, "2026-11-30": 1, "2026-12-02": 1 };

it("monthTotal cuenta los entrenamientos del mes, no los días", () => {
  expect(monthTotal(DAYS, "2026-10")).toBe(3);
  expect(monthTotal(DAYS, "2026-09")).toBe(0);
});

it("monthOfWeek: una semana entre dos meses se muestra en el de su último entrenamiento", () => {
  expect(monthOfWeek(DAYS, "2026-11-30")).toBe("2026-12");
  expect(monthOfWeek({ "2026-11-30": 1 }, "2026-11-30")).toBe("2026-11");
});

describe("pickedFrom", () => {
  const at = (dia?: unknown, mes?: unknown) => pickedFrom({ dia, mes }, DAYS, "2026-12-29");
  it("sin nada, el mes de hoy; con un día, el suyo; con los dos, cada uno", () => {
    expect(at()).toEqual({ day: null, month: "2026-12" });
    expect(at("2026-10-31")).toEqual({ day: "2026-10-31", month: "2026-10" });
    expect(at("2026-11-30", "2026-12")).toEqual({ day: "2026-11-30", month: "2026-12" });
    expect(at(undefined, "2026-10")).toEqual({ day: null, month: "2026-10" });
  });
  it("lo que no existe no filtra nada", () => {
    expect(at("2026-10-02")).toEqual({ day: null, month: "2026-12" });
    for (const bad of ["2026-13", "octubre", "2026-09", "2027-01", ["2026-10"]]) expect(at(undefined, bad).month).toBe("2026-12");
  });
});

describe("WorkoutCalendar", () => {
  const week = (weekKey: string, days: number, current = false): GoalWeek => ({ weekKey, goal: 3, done: Math.min(3, days), extra: Math.max(0, days - 3), days, current });
  const render = (days: Record<string, number>, over: Partial<Parameters<typeof WorkoutCalendar>[0]> = {}) =>
    html(h(WorkoutCalendar, { days, weeks: [week("2026-12-21", 3), week("2026-12-28", 1, true)], today: "2026-12-29", month: "2026-12", onMonth: () => {}, picked: null, onPick: () => {}, ...over }));

  it("la semana del registro sin cumplir no lleva cuenta al costado", () => {
    const weeks = [{ ...week("2026-12-21", 2), skipped: true as const }, week("2026-12-28", 1, true)];
    const out = render({ "2026-12-22": 1, "2026-12-28": 1 }, { weeks });
    expect(out).not.toContain("2/3");
    expect(out).toContain("martes 22 de diciembre, 1 entrenamiento");
    expect(out).toContain("1/3");
  });

  it("solo los días entrenados son botones, con su nombre y cuántos fueron", () => {
    const out = render({ "2026-12-26": 2, "2026-12-28": 1 });
    const names = [...out.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(names).toEqual(["Mes anterior", "Mes siguiente", "sábado 26 de diciembre, 2 entrenamientos", "lunes 28 de diciembre, 1 entrenamiento"]);
    expect(out).toContain("Diciembre 2026");
  });

  it("no va al futuro ni antes del primer entrenamiento", () => {
    const disabled = (out: string) => [...out.matchAll(/<button[^>]*>/g)].filter((m) => m[0].includes("disabled=")).map((m) => /aria-label="([^"]*)"/.exec(m[0])![1]);
    expect(disabled(render({ "2026-11-20": 1 }))).toEqual(["Mes siguiente"]);
    expect(disabled(render({ "2026-12-26": 1 }))).toEqual(["Mes anterior", "Mes siguiente"]);
  });

  it("marca la semana cumplida, la cuenta de la que no, y el día elegido", () => {
    const out = render({ "2026-12-26": 1 }, { picked: "2026-12-26" });
    expect(out.split('data-met="true"')).toHaveLength(2);
    expect(out).toContain("Semana cumplida");
    expect(out).toContain("1 de 3 días");
    expect(out).toMatch(/aria-label="sábado 26 de diciembre, 1 entrenamiento"[^>]*aria-pressed="true"/);
  });
});
