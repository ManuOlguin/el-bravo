import "server-only";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { formatAwardValue } from "@/src/features/season/award-format";
import { SEASON_AWARD_INFO, SEASON_AWARD_TYPES, isSeasonAwardType } from "@/src/server/scoring/awards";
import type { StandingRow } from "@/src/server/scoring/types";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";

export type ResultsDocument = {
  group: string;
  season: string;
  awards: { name: string; detail: string; winners: string[]; value: string; points: number }[];
  podium: { rank: number; name: string; points: number }[];
  table: { rank: number; name: string; points: number }[];
  out: { name: string; label: "Se fue" | "Descalificado"; points: number | null }[];
};

const nameOf = (r: StandingRow) => personName({ id: r.userId, name: r.name, deletedAt: r.deletedAt });

/** Todo lo que se imprime. Quien la llama ya comprobó que es admin; antes de entregarlo tiene que pasar por `registerPdfDownload`. */
export async function getResultsDocument(seasonId: string): Promise<ResultsDocument> {
  const [s, active, inactive] = await Promise.all([
    prisma.season.findUniqueOrThrow({
      where: { id: seasonId },
      select: {
        name: true,
        group: { select: { name: true } },
        awards: {
          select: {
            awardType: true,
            bonusPoints: true,
            winners: { orderBy: { userId: "asc" }, select: { value: true, user: { select: { id: true, name: true, deletedAt: true } } } },
          },
        },
      },
    }),
    getSeasonStandings(seasonId),
    getInactiveStandings(seasonId),
  ]);
  const table = active.map((r) => ({ rank: r.rank, name: nameOf(r), points: r.points }));
  const order = (t: string) => (SEASON_AWARD_TYPES as readonly string[]).indexOf(t);
  return {
    group: s.group.name,
    season: s.name,
    awards: [...s.awards]
      .sort((a, b) => order(a.awardType) - order(b.awardType))
      .flatMap((a) => {
        if (!isSeasonAwardType(a.awardType)) return [];
        const info = SEASON_AWARD_INFO[a.awardType];
        return [
          {
            name: info.name,
            detail: info.description,
            winners: a.winners.map((w) => personName(w.user)).sort((x, y) => x.localeCompare(y, "es")),
            value: a.winners.length ? formatAwardValue(a.awardType, a.winners[0].value) : "",
            points: info.shame ? 0 : a.bonusPoints,
          },
        ];
      }),
    podium: table.filter((r) => r.rank <= 3),
    table,
    out: inactive.map((r) =>
      r.state === "disqualified"
        ? { name: nameOf(r), label: "Descalificado" as const, points: null }
        : { name: nameOf(r), label: "Se fue" as const, points: r.points }
    ),
  };
}

/**
 * Se llama con el PDF ya armado: gasta el link y deja registrado quién abrió los resultados, todo junto.
 * `false` si el link ya se usó: entonces el PDF no se entrega.
 */
export async function registerPdfDownload({ seasonId, userId, nonce }: { seasonId: string; userId: string; nonce: string }, now: Date = new Date()): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.season.updateMany({ where: { id: seasonId, resultsPdfNonce: nonce, finalizedAt: { not: null } }, data: { resultsPdfNonce: null } });
    if (!count) return false;
    await tx.season.updateMany({ where: { id: seasonId, resultsPublishedAt: null, resultsOpenedAt: null }, data: { resultsOpenedAt: now, resultsOpenedById: userId } });
    await tx.season.updateMany({ where: { id: seasonId, resultsPublishedAt: null }, data: { resultsDelivery: "in_person" } });
    return true;
  });
}
