import "server-only";
import type { Prisma } from "@prisma/client";
import { dbDateToLocalDate } from "@/src/lib/time";
import { isSeasonAwardType } from "@/src/server/scoring/awards";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import type { EditableSeason, SeasonSummary } from "./types";

/** Select de Prisma para armar un `SeasonSummary` (sin datos sensibles). */
export const seasonSummarySelect = {
  id: true,
  groupId: true,
  name: true,
  description: true,
  startDate: true,
  endDate: true,
  weeklyGoal: true,
  minDailyMinutes: true,
  dayBasePoints: true,
  timePointsFactor: true,
  timeCurveMinutes: true,
  maxDailyMinutes: true,
  weeklyGoalBonus: true,
  streakBonusStep: true,
  streakBonusCap: true,
  activeStreakBonusStep: true,
  activeStreakBonusCap: true,
  resultsReveal: true,
  pointsVisibility: true,
  showAwards: true,
  showAwardPoints: true,
  showAwardLeaders: true,
  resultsOpenedAt: true,
  resultsOpenedById: true,
  resultsDelivery: true,
  finalizedAt: true,
  resultsPublishedAt: true,
  categories: { select: { weight: true, activityCategory: { select: { id: true, name: true, sortOrder: true } } } },
  awards: { select: { awardType: true, bonusPoints: true } },
  members: { where: { leftAt: null, disqualifiedAt: null }, select: { userId: true } },
} satisfies Prisma.SeasonSelect;

export type SeasonSummaryRow = Prisma.SeasonGetPayload<{ select: typeof seasonSummarySelect }>;

const awardsOf = (s: Pick<SeasonSummaryRow, "awards">) =>
  s.awards.flatMap((a) => (isSeasonAwardType(a.awardType) ? [{ awardType: a.awardType, bonusPoints: a.bonusPoints }] : []));

/** Para el formulario de edición, que es solo de admins. */
export const toEditableSeason = (s: SeasonSummaryRow, viewerId: string, timezone: string, now: Date): EditableSeason => ({
  ...toSeasonSummary(s, viewerId, timezone, now),
  awards: awardsOf(s),
});

export function toSeasonSummary(s: SeasonSummaryRow, viewerId: string, timezone: string, now: Date): SeasonSummary {
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    startDate: dbDateToLocalDate(s.startDate),
    endDate: dbDateToLocalDate(s.endDate),
    status: statusOfDbSeason({ startDate: s.startDate, endDate: s.endDate, finalizedAt: s.finalizedAt, group: { timezone } }, now),
    resultsReveal: s.resultsReveal,
    pointsVisibility: s.pointsVisibility,
    showAwards: s.showAwards,
    showAwardPoints: s.showAwardPoints,
    // Se valida también al leer: con puntos tapados no hay líderes.
    showAwardLeaders: s.showAwards && s.showAwardLeaders && s.pointsVisibility === "all",
    resultsOpenedAt: s.resultsOpenedAt?.toISOString() ?? null,
    resultsOpenedById: s.resultsOpenedById,
    resultsDelivery: s.resultsDelivery,
    resultsPublished: !!s.resultsPublishedAt,
    joined: s.members.some((m) => m.userId === viewerId),
    memberCount: s.members.length,
    weeklyGoal: s.weeklyGoal,
    categories: [...s.categories]
      .sort((a, b) => a.activityCategory.sortOrder - b.activityCategory.sortOrder || a.activityCategory.name.localeCompare(b.activityCategory.name))
      .map((c) => ({ id: c.activityCategory.id, name: c.activityCategory.name, weight: Number(c.weight) })),
    awards: awardsOf(s).map((a) => ({ ...a, bonusPoints: s.showAwardPoints ? a.bonusPoints : null })),
    rules: {
      weeklyGoal: s.weeklyGoal,
      minDailyMinutes: s.minDailyMinutes,
      dayBasePoints: s.dayBasePoints,
      timePointsFactor: s.timePointsFactor,
      timeCurveMinutes: s.timeCurveMinutes,
      maxDailyMinutes: s.maxDailyMinutes,
      weeklyGoalBonus: s.weeklyGoalBonus,
      streakBonusStep: s.streakBonusStep,
      streakBonusCap: s.streakBonusCap,
      activeStreakBonusStep: s.activeStreakBonusStep,
      activeStreakBonusCap: s.activeStreakBonusCap,
    },
  };
}
