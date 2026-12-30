import { describe, expect, it } from "vitest";
import { EMPTY_AWARD_CONTEXT } from "@/src/server/scoring/awards";
import type { SeasonRules, SeasonScores, UserTotals } from "@/src/server/scoring/types";
import { rankAward } from "./award-rankings";

const rules: SeasonRules = {
  startDate: "2026-11-02", endDate: "2026-11-29", timezone: "America/Argentina/Buenos_Aires", weeklyGoal: 3, minDailyMinutes: 20, dayBasePoints: 10,
  timePointsFactor: 10, timeCurveMinutes: 30, maxDailyMinutes: 240, weeklyGoalBonus: 20, streakBonusStep: 5, streakBonusCap: 25, activeStreakBonusStep: 2,
  activeStreakBonusCap: 10, categoryWeights: {},
};
const totals = (userId: string, o: Partial<UserTotals>): UserTotals => ({
  userId, points: 0, daysTrained: 0, activities: 0, minutes: 0, weeksGoalMet: 0, currentStreak: 0, bestStreak: 0, longestActivityMinutes: 0, categories: 0, weeks: [], ...o,
});
const scores = (days: Record<string, number>, key: "daysTrained" | "weeksGoalMet" = "daysTrained"): SeasonScores => ({
  lines: [], ranked: [], totals: Object.entries(days).map(([id, n]) => totals(id, { [key]: n })),
});
const rank = (type: Parameters<typeof rankAward>[0], winners: Record<string, number>, s: SeasonScores, ctx = EMPTY_AWARD_CONTEXT) =>
  rankAward(type, Object.entries(winners).map(([userId, value]) => ({ userId, value })), { scores: s, activities: [], rules, ctx }).map((r) => [r.place, r.userId, r.value]);

describe("el ranking entero de un premio", () => {
  it("de más a menos, con el ganador que quedó guardado adelante; quien no hizo nada va sin puesto", () => {
    expect(rank("most_days", { a: 9 }, scores({ d: 0, c: 4, a: 9, b: 7 }))).toEqual([[1, "a", 9], [2, "b", 7], [3, "c", 4], [null, "d", 0]]);
  });
  it("los empatados comparten puesto y el siguiente se saltea, como en la tabla", () => {
    expect(rank("most_days", { a: 9, b: 9 }, scores({ a: 9, b: 9, c: 4 }))).toEqual([[1, "a", 9], [1, "b", 9], [3, "c", 4]]);
    expect(rank("most_days", { a: 9 }, scores({ a: 9, b: 7, c: 7, d: 1 })).map((r) => r[0])).toEqual([1, 2, 2, 4]);
  });
  it("con una o dos personas no inventa a nadie; sin ganador no hay ranking", () => {
    expect(rank("most_days", { a: 9 }, scores({ a: 9 }))).toEqual([[1, "a", 9]]);
    expect(rank("most_days", {}, scores({ a: 0, b: 0 }))).toEqual([]);
  });
  it("El Fantasma va al revés: de menos a más días", () => {
    expect(rank("ghost", { a: 0 }, scores({ c: 5, a: 0, b: 3, d: 5 }))).toEqual([[1, "a", 0], [2, "b", 3], [3, "c", 5], [3, "d", 5]]);
  });
  it("Asistencia perfecta: atrás, quienes más semanas cumplieron", () => {
    expect(rank("perfect_attendance", { a: 4 }, scores({ a: 4, b: 3, c: 0 }, "weeksGoalMet"))).toEqual([[1, "a", 4], [2, "b", 3], [null, "c", 0]]);
  });
  it("si algo cambió después del cierre, el ganador no se mueve y nadie aparece con más que él", () => {
    const ctx = { ...EMPTY_AWARD_CONTEXT, reactionsReceived: new Map([["a", 5], ["b", 20], ["c", 8]]) };
    expect(rank("popular", { a: 12 }, scores({ a: 1, b: 1, c: 1 }), ctx)).toEqual([[1, "a", 12], [2, "c", 8]]);
  });
});
