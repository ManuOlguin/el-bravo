import { describe, expect, it } from "vitest";
import { SEASON_AWARD_TYPES } from "@/src/server/scoring/awards";
import { CONSTANCY_AWARDS, endEarlierText, errorsOfStep, firstStepWithError, OTHER_AWARDS, stepOf } from "./wizard-steps";

describe("pasos del asistente", () => {
  it("cada campo va en su paso", () => {
    expect(["name", "startDate", "weeklyGoal", "minDailyMinutes", "categories", "awards", "award.most_days", "pointsVisibility", "showAwards", "rules.dayBasePoints"].map(stepOf)).toEqual([1, 1, 2, 2, 3, 4, 4, 2, 4, 5]);
  });
  it("errores del paso y primer paso con error", () => {
    const e = { "rules.dayBasePoints": "x", weeklyGoal: "y" };
    expect(errorsOfStep(e, 2)).toEqual({ weeklyGoal: "y" });
    expect(firstStepWithError(e)).toBe(2);
    expect(firstStepWithError({})).toBeNull();
  });
  it("están todos los premios, una vez cada uno, y los grupos no llevan emoji", () => {
    const all = [...CONSTANCY_AWARDS, ...OTHER_AWARDS.flatMap((g) => g.types)];
    expect([...all].sort()).toEqual([...SEASON_AWARD_TYPES].sort());
    expect(OTHER_AWARDS.map((g) => g.label)).toEqual(["Clásicos", "Músculos", "Horarios", "Deportes", "Social", "De la vergüenza"]);
  });
});

describe("endEarlierText", () => {
  const season = { status: "active", endDate: "2027-01-10", resultsReveal: "manual" } as const;
  it("pregunta solo si adelanta el final de una en curso", () => {
    expect(endEarlierText(season, "2027-01-10", "2026-12-28")).toBeNull();
    expect(endEarlierText(season, "2027-01-12", "2026-12-28")).toBeNull();
    expect(endEarlierText({ ...season, status: "upcoming" }, "2027-01-02", "2026-12-28")).toBeNull();
  });
  it("dice cuándo cierra y qué pasa con los resultados", () => {
    expect(endEarlierText(season, "2027-01-02", "2026-12-28")).toBe("Pasa a terminar el 2 ene en lugar del 10 ene. Ahí se congelan los puntos y la entrega la hacés cuando quieras. El grupo recibe una notificación.");
    expect(endEarlierText({ ...season, resultsReveal: "auto" }, "2026-12-20", "2026-12-28")).toBe("Esa fecha ya pasó: se cierra al guardar. Ahí se congelan los puntos y se publican los resultados. El grupo recibe una notificación.");
  });
});
