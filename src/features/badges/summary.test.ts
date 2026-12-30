import { expect, it } from "vitest";
import { amount, closestBadge, earnedFirst, levelStatus, missingFor, missingLine } from "./summary";

const b = (code: string, level: number, progress: number, nextThreshold: number | null) => ({ code, level, progress, nextThreshold });

it("earnedFirst ordena por nivel y conserva el orden del catálogo", () => {
  expect(earnedFirst([b("a", 0, 1, 5), b("b", 1, 7, 10), b("c", 2, 30, 50), b("d", 1, 6, 10)]).map((x) => x.code)).toEqual(["c", "b", "d", "a"]);
});

it("closestBadge mira la proporción y saltea las completas", () => {
  expect(closestBadge([b("a", 3, 90, null), b("b", 1, 7, 10), b("c", 2, 45, 50)])?.code).toBe("c");
  expect(closestBadge([b("a", 3, 90, null)])).toBeNull();
  expect(closestBadge([])).toBeNull();
});

it("missingFor y levelStatus", () => {
  const TZ = "America/Argentina/Buenos_Aires";
  const badge = b("a", 1, 7, 10);
  expect(missingFor(badge)).toBe(3);
  expect(missingFor(b("z", 3, 90, null))).toBe(0);
  // 01:00 UTC del 15 todavía es 14 en Buenos Aires.
  expect(levelStatus(badge, { level: 1, threshold: 5, achievedAt: new Date("2026-12-15T01:00:00Z") }, true, TZ)).toContain("14 dic");
  expect(levelStatus(badge, { level: 1, threshold: 5 }, true, TZ)).toBe("Lograda");
  expect(levelStatus(badge, { level: 2, threshold: 10 }, true, TZ)).toBe("te faltan 3");
  expect(levelStatus(badge, { level: 2, threshold: 8 }, true, TZ)).toBe("te falta 1");
  expect(levelStatus(badge, { level: 2, threshold: 10 }, false, TZ)).toBe("");
  expect(levelStatus(badge, { level: 3, threshold: 20 }, true, TZ)).toBe("");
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
  expect(missingLine(c(3, 8, 10, { one: "semana", many: "semanas" }))).toBe("Faltan 2 semanas para el nivel 4");
  expect(missingLine(c(2, 142, 150, workouts))).toBe("Faltan 8 entrenamientos para el nivel 3");
  expect(missingLine(c(0, 9, 10, workouts))).toBe("Falta 1 entrenamiento para ganarla");
  expect(missingLine(c(1, 0, 1500, workouts))).toBe("Faltan 1.500 entrenamientos para el nivel 2");
  expect(missingLine(c(0, 9, 10))).toBe("Falta 1 para ganarla");
  expect(missingLine(c(4, 900, null, workouts))).toBeNull();
});
