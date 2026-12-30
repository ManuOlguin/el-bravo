/** Qué cambió de una temporada al guardarla (R3). Puro: decide si hay que avisarle al grupo. */
import type { PointsVisibility } from "./visibility-core";

export const RULE_KEYS = [
  "weeklyGoal",
  "minDailyMinutes",
  "dayBasePoints",
  "timePointsFactor",
  "timeCurveMinutes",
  "maxDailyMinutes",
  "weeklyGoalBonus",
  "streakBonusStep",
  "streakBonusCap",
  "activeStreakBonusStep",
  "activeStreakBonusCap",
] as const;
export type RuleKey = (typeof RULE_KEYS)[number];

export type SeasonSnapshot = {
  startDate: string;
  endDate: string;
  rules: Record<RuleKey, number>;
  categories: { activityCategoryId: string; weight: number }[];
  awards: { awardType: string; bonusPoints: number }[];
};
/** Lo que llega del formulario: una regla que falta es una regla que no se tocó. */
export type SeasonDraft = Omit<SeasonSnapshot, "rules"> & { rules: Partial<Record<RuleKey, number>> };

const signature = (pairs: [string, number][]) =>
  pairs
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("|");

export type SeasonChanges = { rules: boolean; startMoved: boolean; endEarlier: boolean; endLater: boolean };

export function seasonChanges(before: SeasonSnapshot, after: SeasonDraft): SeasonChanges {
  const rule = RULE_KEYS.some((k) => after.rules[k] !== undefined && after.rules[k] !== before.rules[k]);
  // Peso 0 y "no está" son lo mismo para los puntos.
  const cats = (l: SeasonSnapshot["categories"]) =>
    signature(l.filter((c) => c.weight > 0).map((c) => [c.activityCategoryId, c.weight]));
  const awards = (l: SeasonSnapshot["awards"]) => signature(l.map((a) => [a.awardType, a.bonusPoints]));
  return {
    rules: rule || cats(before.categories) !== cats(after.categories) || awards(before.awards) !== awards(after.awards),
    startMoved: before.startDate !== after.startDate,
    endEarlier: after.endDate < before.endDate,
    endLater: after.endDate > before.endDate,
  };
}

export type AwardViewSettings = { showAwards: boolean; showAwardPoints: boolean; showAwardLeaders: boolean };

/** Los tres ajustes de premios a la vista, sin combinaciones imposibles. Lo que no viene queda como estaba. */
export function resolveAwardView(
  current: AwardViewSettings,
  input: Partial<AwardViewSettings>,
  mode: PointsVisibility
): { ok: true; value: AwardViewSettings } | { ok: false; error: string } {
  const showAwards = input.showAwards ?? current.showAwards;
  if (input.showAwardLeaders && mode !== "all") {
    return { ok: false, error: "Con los puntos tapados no se puede mostrar quién va ganando." };
  }
  return {
    ok: true,
    value: {
      showAwards,
      showAwardPoints: showAwards && (input.showAwardPoints ?? current.showAwardPoints),
      showAwardLeaders: showAwards && mode === "all" && (input.showAwardLeaders ?? current.showAwardLeaders),
    },
  };
}
