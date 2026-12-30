import { describe, expect, it } from "vitest";
import { resolveAwardView, seasonChanges, type SeasonSnapshot } from "./changes";

const before: SeasonSnapshot = {
  startDate: "2026-11-02",
  endDate: "2026-11-29",
  rules: { weeklyGoal: 3, minDailyMinutes: 20, dayBasePoints: 10, timePointsFactor: 10, timeCurveMinutes: 30, maxDailyMinutes: 240, weeklyGoalBonus: 20, streakBonusStep: 5, streakBonusCap: 25, activeStreakBonusStep: 2, activeStreakBonusCap: 10 },
  categories: [{ activityCategoryId: "gym", weight: 1 }, { activityCategoryId: "run", weight: 0 }],
  awards: [{ awardType: "most_days", bonusPoints: 10 }, { awardType: "legs", bonusPoints: 0 }],
};
const NOTHING = { rules: false, startMoved: false, endEarlier: false, endLater: false };

describe("seasonChanges", () => {
  it("guardar sin tocar nada no es un cambio, aunque venga en otro orden", () => {
    expect(seasonChanges(before, { ...before, rules: {}, categories: [{ activityCategoryId: "gym", weight: 1 }], awards: [...before.awards].reverse() })).toEqual(NOTHING);
  });
  it("una regla, un peso o un premio distinto es cambio de reglas", () => {
    expect(seasonChanges(before, { ...before, rules: { weeklyGoal: 4 } }).rules).toBe(true);
    expect(seasonChanges(before, { ...before, categories: [{ activityCategoryId: "gym", weight: 1.5 }] }).rules).toBe(true);
    expect(seasonChanges(before, { ...before, awards: [{ awardType: "most_days", bonusPoints: 5 }] }).rules).toBe(true);
  });
  it("fechas", () => {
    expect(seasonChanges(before, { ...before, endDate: "2026-11-20" })).toEqual({ ...NOTHING, endEarlier: true });
    expect(seasonChanges(before, { ...before, endDate: "2026-12-06" })).toEqual({ ...NOTHING, endLater: true });
    expect(seasonChanges(before, { ...before, startDate: "2026-11-01" })).toEqual({ ...NOTHING, startMoved: true });
  });
});

describe("resolveAwardView", () => {
  const on = { showAwards: true, showAwardPoints: true, showAwardLeaders: true };
  it("lo que no viene no se toca", () => expect(resolveAwardView(on, {}, "all")).toEqual({ ok: true, value: on }));
  it("apagar los premios apaga lo que cuelga", () =>
    expect(resolveAwardView(on, { showAwards: false }, "all")).toEqual({ ok: true, value: { showAwards: false, showAwardPoints: false, showAwardLeaders: false } }));
  it("quién va ganando no se puede con puntos tapados", () => {
    expect(resolveAwardView(on, { showAwardLeaders: true }, "chase").ok).toBe(false);
    expect(resolveAwardView(on, {}, "hidden")).toEqual({ ok: true, value: { ...on, showAwardLeaders: false } });
  });
});
