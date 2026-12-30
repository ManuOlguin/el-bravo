/** Ciclo de vida de temporadas (roadmap D3): estado derivado y finalización automática. */
import { prisma } from "@/src/lib/db";
import { dbDateToLocalDate, localDateOf } from "@/src/lib/time";
import { finalizeSeason } from "@/src/server/scoring/recompute";
import { loadPrefs } from "@/src/server/notifications/preferences";
import { AUTO_PUBLISH_DAYS, canAutoPublish } from "./results-schedule";
import { seasonStatus, type SeasonStatus } from "./status";

type SeasonForStatus = { startDate: Date; endDate: Date; finalizedAt: Date | null; group: { timezone: string } };

/** Estado de una temporada leída de la DB, con la fecha local de hoy en la zona de su grupo. */
export function statusOfDbSeason(s: SeasonForStatus, now: Date = new Date()): SeasonStatus {
  return seasonStatus(
    { startDate: dbDateToLocalDate(s.startDate), endDate: dbDateToLocalDate(s.endDate), finalizedAt: s.finalizedAt },
    localDateOf(now, s.group.timezone)
  );
}

/** Respaldo del cron: si la temporada terminó y publica sola (`resultsReveal: auto`), la finaliza. Idempotente. */
export async function finalizeSeasonIfDue(seasonId: string, now: Date = new Date()): Promise<boolean> {
  const s = await prisma.season.findUnique({
    where: { id: seasonId },
    select: { startDate: true, endDate: true, finalizedAt: true, resultsReveal: true, group: { select: { timezone: true } } },
  });
  if (!s || s.resultsReveal !== "auto" || statusOfDbSeason(s, now) !== "ended") return false;
  await finalizeSeason(seasonId, { publish: true, now });
  return true;
}

/** Cron diario: cierra las temporadas que ya terminaron en la zona de su grupo. Solo las viejas `auto` se publican solas. */
export async function finalizeDueSeasons(now: Date = new Date()): Promise<string[]> {
  // Prefiltro en UTC (endDate es medianoche UTC de la fecha local); el filtro exacto es por zona del grupo.
  const candidates = await prisma.season.findMany({
    where: { finalizedAt: null, endDate: { lt: new Date(now.getTime() + 86_400_000) } },
    select: { id: true, startDate: true, endDate: true, finalizedAt: true, resultsReveal: true, group: { select: { timezone: true } } },
    orderBy: { endDate: "asc" },
  });
  const done: string[] = [];
  for (const s of candidates) {
    if (statusOfDbSeason(s, now) !== "ended") continue;
    try {
      await finalizeSeason(s.id, { publish: s.resultsReveal === "auto", now });
      done.push(s.id);
    } catch (e) {
      console.error("[cron seasons] no se pudo finalizar", s.id, e); // una temporada rota no frena al resto
    }
  }
  return done;
}

/** Cron diario: publica las cerradas que ningún admin abrió, descargó ni empezó a entregar (C1). */
export async function publishUntouchedSeasons(now: Date = new Date()): Promise<string[]> {
  const untouched = { resultsPublishedAt: null, resultsOpenedAt: null, resultsDelivery: null };
  const seasons = await prisma.season.findMany({
    where: { ...untouched, finalizedAt: { lte: new Date(now.getTime() - AUTO_PUBLISH_DAYS * 86_400_000) } },
    select: {
      id: true,
      finalizedAt: true,
      resultsPublishedAt: true,
      resultsOpenedAt: true,
      resultsDelivery: true,
      group: { select: { members: { where: { role: "admin", leftAt: null, status: "accepted" }, select: { userId: true } } } },
    },
  });
  const done: string[] = [];
  for (const s of seasons) {
    try {
      const admins = s.group.members.map((m) => m.userId);
      const [first, prefs] = await Promise.all([
        prisma.notification.findFirst({
          where: { type: "season_results_pending", seasonId: s.id, createdAt: { gte: s.finalizedAt! } },
          orderBy: { createdAt: "asc" },
          select: { createdAt: true },
        }),
        loadPrefs(admins, ["season_results_pending"]),
      ]);
      const reachable = admins.some((id) => prefs(id, "season_results_pending").inApp);
      if (!canAutoPublish(s, now, { warnedAt: first?.createdAt ?? null, reachable })) continue;
      // La condición va de nuevo en el UPDATE: un admin puede estar abriéndola, o el dueño reabriéndola, en este momento.
      const { count } = await prisma.season.updateMany({ where: { id: s.id, ...untouched, finalizedAt: s.finalizedAt }, data: { resultsPublishedAt: now } });
      if (count) done.push(s.id);
    } catch (e) {
      console.error("[cron seasons] no se pudo publicar", s.id, e);
    }
  }
  return done;
}
