import "server-only";
import { prisma } from "@/src/lib/db";
import { toWho } from "@/src/lib/person";
import { weekKeysBetween } from "@/src/lib/time";
import { SCORE_REASON } from "@/src/server/scoring/compute";
import { standingsView } from "@/src/server/seasons/visibility";
import { buildBoard, type Board } from "./board";
import { awaitingResults, type OpenedBy, type SeasonSummary } from "./types";

/** El día sumó: lo decide el motor (`reason` null, o "Sumó al tiempo del día"). */
export const isCounted = (reason: string | null) => reason === null || reason === SCORE_REASON.merged;

/** Fecha local del día que guardó el motor en `ScoreEntry.detail`. */
export function entryDay(detail: unknown): string | null {
  const day = (detail as { day?: unknown } | null)?.day;
  return typeof day === "string" ? day : null;
}

/** La tabla de una temporada para `viewerId`, o null si está sellada. Qué se ve lo decide `standingsView`; acá solo se suman los días de cada semana. */
export async function getSeasonBoard(season: Pick<SeasonSummary, "id" | "startDate" | "endDate" | "status">, viewerId: string, now: Date): Promise<Board | null> {
  const [view, entries] = await Promise.all([
    standingsView({ seasonId: season.id, viewerId, now }),
    prisma.scoreEntry.findMany({ where: { seasonId: season.id, kind: "workout" }, select: { userId: true, weekKey: true, reason: true, detail: true } }),
  ]);
  const sets = new Map<string, Map<string, Set<string>>>();
  for (const e of entries) {
    const day = entryDay(e.detail);
    if (!day || !e.weekKey || !isCounted(e.reason)) continue;
    const weeks = sets.get(e.userId) ?? new Map<string, Set<string>>();
    sets.set(e.userId, weeks.set(e.weekKey, (weeks.get(e.weekKey) ?? new Set<string>()).add(day)));
  }
  const days = new Map([...sets].map(([userId, weeks]) => [userId, new Map([...weeks].map(([k, s]) => [k, s.size]))]));
  return buildBoard({
    view,
    weekKeys: weekKeysBetween(season.startDate, season.endDate),
    closed: season.status === "ended" || season.status === "finalized",
    days,
  });
}

/** Quién abrió los resultados que todavía no se publicaron: el grupo lo ve. */
export async function getOpenedBy(s: SeasonSummary | null, viewerId: string): Promise<OpenedBy | null> {
  if (!s || !awaitingResults(s) || !s.resultsOpenedById) return null;
  const u = await prisma.user.findUnique({ where: { id: s.resultsOpenedById }, select: { id: true, name: true, photoUrl: true, deletedAt: true } });
  return u ? { ...toWho(u, viewerId), ...(u.deletedAt ? { gone: true } : {}) } : null;
}
