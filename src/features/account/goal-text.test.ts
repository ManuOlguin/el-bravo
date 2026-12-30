import { expect, it } from "vitest";
import { daysPerWeek, goalRowDetail, waitsForMonday } from "./goal-text";

it("daysPerWeek", () => {
  expect(daysPerWeek(1)).toBe("1 día por semana");
  expect(daysPerWeek(4)).toBe("4 días por semana");
});

it("la fila de Ajustes dice lo de esta semana y lo que viene", () => {
  expect(goalRowDetail({ current: 3, pending: null, firstChoice: false })).toBe("3 días por semana");
  expect(goalRowDetail({ current: 3, pending: 5, firstChoice: false })).toBe("3 días por semana. Desde el lunes, 5.");
});

it("la nota aparece solo si lo elegido espera al lunes", () => {
  const goal = { current: 3, pending: null, firstChoice: false };
  expect(waitsForMonday(4, goal)).toBe(true);
  expect(waitsForMonday(3, goal)).toBe(false);
  expect(waitsForMonday(4, { ...goal, firstChoice: true })).toBe(false);
});
