import { expect, it } from "vitest";
import { amount, missingFor, missingLine } from "./summary";

it("missingFor", () => {
  expect(missingFor({ progress: 7, nextThreshold: 10 })).toBe(3);
  expect(missingFor({ progress: 90, nextThreshold: null })).toBe(0);
});

it("amount", () => {
  expect(amount(1, { one: "serie", many: "series" })).toBe("1 serie");
  expect(amount(2702, { one: "min", many: "min" })).toBe("2.702 min");
  expect(amount(4, null)).toBe("4");
});

it("missingLine dice cuánto falta, de qué y para qué", () => {
  const c = (levelAfter: number, progressAfter: number, nextThreshold: number | null, unit?: { one: string; many: string }) => ({ levelAfter, progressAfter, nextThreshold, unit });
  const workouts = { one: "entrenamiento", many: "entrenamientos" };
  expect(missingLine(c(0, 505, 600, { one: "min", many: "min" }))).toBe("Faltan 95 min para ganarla");
  expect(missingLine(c(3, 8, 10, { one: "semana", many: "semanas" }))).toBe("Faltan 2 semanas para Platino");
  expect(missingLine(c(2, 142, 150, workouts))).toBe("Faltan 8 entrenamientos para Oro");
  expect(missingLine(c(0, 9, 10, workouts))).toBe("Falta 1 entrenamiento para ganarla");
  expect(missingLine(c(1, 0, 1500, workouts))).toBe("Faltan 1.500 entrenamientos para Plata");
  expect(missingLine(c(0, 9, 10))).toBe("Falta 1 para ganarla");
  expect(missingLine(c(4, 900, null, workouts))).toBeNull();
});
