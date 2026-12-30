/**
 * Insignias que se mueven sin guardar un entrenamiento: una reacción, una rutina copiada, una temporada publicada.
 * Recalcula solo lo que corresponde y avisa igual que `badge_level_up` de un entrenamiento. Nunca rompe lo que la llamó.
 */
import { prisma } from "@/src/lib/db";
import { notify } from "@/src/server/notifications";
import type { MetricSource } from "./metrics";
import { recomputeUserBadges } from "./recompute";

export async function awardBadges(userId: string, source: MetricSource, opts: { quiet?: boolean } = {}): Promise<void> {
  try {
    const gained = (await recomputeUserBadges(userId, { sources: [source] })).filter((c) => c.levelAfter > c.levelBefore);
    if (opts.quiet || gained.length === 0) return;
    const followers = await prisma.follow.findMany({ where: { followingId: userId, follower: { isActive: true } }, select: { followerId: true } });
    for (const b of gained) {
      await notify({
        recipientIds: [userId, ...followers.map((f) => f.followerId)],
        type: "badge_level_up",
        actorId: userId,
        data: { code: b.code, badgeName: b.name, iconKey: b.iconKey, level: b.levelAfter },
        // La misma clave que usa un entrenamiento: sacar y volver a poner una reacción no avisa dos veces.
        dedupeKey: (r) => `badge:${userId}:${b.code}:${b.levelAfter}:${r}`,
      });
    }
  } catch (e) {
    console.error("[badges]", source, e);
  }
}

/** Las de temporada, para quienes compitieron en ella. Sirve al publicar, y también al reabrir: ahí bajan. */
export async function awardSeasonBadges(seasonId: string): Promise<void> {
  const people = await prisma.seasonStanding.findMany({ where: { seasonId }, select: { userId: true } });
  for (const { userId } of people) await awardBadges(userId, "seasons");
}

/** Para el cron: las temporadas publicadas en los últimos 7 días. Correrlo de nuevo no cambia nada. */
export async function awardRecentSeasonBadges(now: Date = new Date()): Promise<string[]> {
  const seasons = await prisma.season.findMany({
    where: { finalizedAt: { not: null }, resultsPublishedAt: { gte: new Date(now.getTime() - 7 * 86_400_000), lte: now } },
    select: { id: true },
  });
  for (const { id } of seasons) await awardSeasonBadges(id);
  return seasons.map((s) => s.id);
}
