import "server-only";
/**
 * Datos de los resultados de una temporada: tabla, premios con ganadores y números del grupo.
 * Todo se deriva de lo que guardó el motor (SeasonStanding / ScoreEntry /
 * SeasonAwardWinner): acá no se calculan puntos.
 */
import { prisma } from "@/src/lib/db";
import type { Who } from "@/src/components/ui/who";
import { hasProfile, toWho } from "@/src/lib/person";
import { localDateOf } from "@/src/lib/time";
import { getGroupForMember } from "@/src/server/groups/queries";
import { isSeasonAwardType, type SeasonAwardType } from "@/src/server/scoring/awards";
import { finalizeSeasonIfDue } from "@/src/server/seasons/lifecycle";
import { averagePoints, type Board } from "./board";
import { getOpenedBy, getSeasonBoard } from "./board-data";
import { countedEntries, countedEntrySelect } from "./counted-entries";
import { seasonStats, type SeasonStats } from "./group-stats";
import { seasonSummarySelect, toSeasonSummary } from "./summary";
import { resultsVisible, type OpenedBy, type SeasonSummary } from "./types";

export type SeasonAwardView = {
  awardType: SeasonAwardType;
  /** `null`: todavía se juega y la temporada no los muestra. */
  bonusPoints: number | null;
  /** `hasProfile`: falso para una cuenta eliminada, que va sin link. */
  winners: { who: Who; hasProfile: boolean; value: number }[];
};

export type SeasonPageData = {
  group: { id: string; name: string; timezone: string; ownerId: string | null; membersCanInvite: boolean; members: { userId: string; role: "admin" | "member"; name: string | null }[] };
  viewer: { id: string; role: "admin" | "member"; timezone: string };
  season: SeasonSummary;
  today: string; // fecha local en la zona del grupo
  /** Hay tabla para quien mira. Es `board !== null`. */
  canSeeStandings: boolean;
  /** Resultados finales (podio/premios) visibles para todos. */
  canSeeResults: boolean;
  /** Null si está sellada: terminó, no se publicó y nadie la abrió. Abierta, a los admins les llega como vista previa. */
  board: Board | null;
  /** Quién abrió los resultados, mientras estén sin publicar. */
  openedBy: OpenedBy | null;
  average: number | null;
  /** Nombres del catálogo activo, para "Qué actividades cuentan". */
  categoryNames: string[];
  awards: SeasonAwardView[];
  stats: SeasonStats | null;
};

/**
 * Lanza `AuthError` si el viewer no es miembro del grupo. Devuelve null si la temporada no existe o
 * no es de ese grupo.
 */
export async function getSeasonPageData(
  groupId: string,
  seasonId: string,
  viewer: { id: string; timezone: string },
  opts: { now?: Date } = {}
): Promise<SeasonPageData | null> {
  const now = opts.now ?? new Date();
  const group = await getGroupForMember(groupId, viewer.id);
  const exists = await prisma.season.findFirst({ where: { id: seasonId, groupId }, select: { id: true } });
  if (!exists) return null;
  await finalizeSeasonIfDue(seasonId, now); // respaldo del cron (D3), idempotente

  const row = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, select: seasonSummarySelect });
  const season = toSeasonSummary(row, viewer.id, group.timezone, now);
  const today = localDateOf(now, group.timezone);
  const canSeeResults = resultsVisible(season);
  const [board, openedBy] = await Promise.all([getSeasonBoard(season, viewer.id, now), getOpenedBy(season, viewer.id)]);

  const [entries, awardRows, categories] = await Promise.all([
    board
      ? prisma.scoreEntry.findMany({
          where: { seasonId, kind: "workout" },
          select: countedEntrySelect,
        })
      : Promise.resolve([]),
    prisma.seasonAward.findMany({
      where: { seasonId },
      orderBy: { id: "asc" },
      select: {
        awardType: true,
        bonusPoints: true,
        winners: {
          // Los ganadores los ve quien puede ver la tabla.
          where: board ? {} : { id: "__none__" },
          orderBy: { userId: "asc" },
          select: { userId: true, value: true, user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } } },
        },
      },
    }),
    prisma.activityCategory.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } }),
  ]);

  // Suman a todo el grupo: si el modo tapa los números de alguien, no se muestran.
  const rows = board?.rows ?? [];
  const numbers = rows.flatMap((r) => (r.stats && r.totalDays !== null ? [{ userId: r.userId, activities: r.stats.activities, minutes: r.stats.minutes, days: r.totalDays }] : []));
  const stats = numbers.length === rows.length ? seasonStats(numbers, countedEntries(entries)) : null;

  return {
    group: {
      id: group.id,
      name: group.name,
      timezone: group.timezone,
      ownerId: group.ownerId,
      membersCanInvite: group.membersCanInvite,
      members: group.members.map((m) => ({ userId: m.userId, role: m.role, name: m.name })),
    },
    viewer: { id: viewer.id, role: group.myRole, timezone: viewer.timezone },
    season,
    today,
    canSeeStandings: board !== null,
    canSeeResults,
    board,
    openedBy,
    average: board ? averagePoints(board.rows) : null,
    categoryNames: categories.map((c) => c.name),
    awards: awardRows.flatMap((a) =>
      isSeasonAwardType(a.awardType)
        ? [
            {
              awardType: a.awardType,
              bonusPoints: season.showAwardPoints || board?.revealed ? a.bonusPoints : null,
              winners: a.winners.map((w) => ({ who: toWho(w.user, viewer.id), hasProfile: hasProfile(w.user), value: w.value })),
            },
          ]
        : []
    ),
    stats,
  };
}
