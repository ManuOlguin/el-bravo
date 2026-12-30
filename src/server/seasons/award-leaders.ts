/** Quién va ganando cada premio (D3). Los puntos los calcula el motor; acá solo se lee y se guarda un rato. */
import { unstable_cache } from "next/cache";
import { prisma } from "@/src/lib/db";
import { computeAwardWinners, hasLiveLeader, isSeasonAwardType, needsAwardContext, type SeasonAwardType } from "@/src/server/scoring/awards";
import { computeSeasonScores } from "@/src/server/scoring/compute";
import { loadAwardContext, loadSeasonInput } from "@/src/server/scoring/recompute";
import { statusOfDbSeason } from "./lifecycle";

export type AwardLeader = { awardType: SeasonAwardType; value: number; userIds: string[] };
/** Los puntos invalidan la clave; las fotos y las reacciones, no: por eso además vence. */
const CACHE_SECONDS = 600;

export async function computeAwardLeaders(seasonId: string, now: Date = new Date()): Promise<AwardLeader[]> {
  return prisma.$transaction(
    async (tx) => {
      const { season, rules, memberIds, activities } = await loadSeasonInput(tx, seasonId);
      const types = season.awards.map((a) => a.awardType).filter(isSeasonAwardType).filter(hasLiveLeader);
      if (!types.length) return [];
      const scores = computeSeasonScores(rules, memberIds, activities, now);
      const ctx = types.some(needsAwardContext) ? await loadAwardContext(tx, activities, new Set(memberIds)) : undefined;
      return types.flatMap((awardType) => {
        const winners = computeAwardWinners(awardType, scores, activities, rules, ctx);
        return winners.length ? [{ awardType, value: winners[0].value, userIds: winners.map((w) => w.userId) }] : [];
      });
    },
    { timeout: 15000 }
  );
}

export async function getAwardLeaders(seasonId: string): Promise<AwardLeader[]> {
  const s = await prisma.season.findUnique({
    where: { id: seasonId },
    select: { startDate: true, endDate: true, finalizedAt: true, lastComputedAt: true, pointsVisibility: true, showAwards: true, showAwardLeaders: true, group: { select: { timezone: true } } },
  });
  // Se valida de nuevo al leer: con puntos tapados, los líderes no salen del servidor.
  if (!s || !s.showAwards || !s.showAwardLeaders || s.pointsVisibility !== "all" || statusOfDbSeason(s) !== "active") return [];
  const version = s.lastComputedAt?.toISOString() ?? "never";
  return unstable_cache(() => computeAwardLeaders(seasonId), ["award-leaders", seasonId, version], { revalidate: CACHE_SECONDS })();
}
