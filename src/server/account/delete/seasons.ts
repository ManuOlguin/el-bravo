import "server-only";
import { prisma } from "@/src/lib/db";
import { lockGroup } from "@/src/server/groups/membership";
import { finalizeSeason } from "@/src/server/scoring";
import { lockOpenSeasons, removeFromSeasons, TX_OPTS } from "@/src/server/scoring/recompute";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";

/**
 * Cierra las temporadas que ya terminaron y nadie cerró. Si no, al cerrarse después se recalcularían sin
 * los entrenamientos de esta persona y su puesto, que ya estaba ganado, quedaría en cero.
 * Publica solo las que publican solas; en las demás sigue decidiendo quien administra.
 */
export async function settleEndedSeasons(userId: string, now: Date): Promise<void> {
  const rows = await prisma.seasonMember.findMany({
    where: { userId, leftAt: null, season: { finalizedAt: null } },
    select: {
      season: {
        select: { id: true, startDate: true, endDate: true, finalizedAt: true, resultsReveal: true, group: { select: { timezone: true } } },
      },
    },
  });
  for (const { season } of rows) {
    if (statusOfDbSeason(season, now) !== "ended") continue;
    await finalizeSeason(season.id, { publish: season.resultsReveal === "auto", now });
  }
}

const ACTIVE = { leftAt: null, status: "accepted" } as const;

/**
 * Inscripciones vivas en temporadas abiertas de un grupo donde ya no está: `leaveGroup` no llega a ellas, porque
 * para el grupo la persona ya se fue. Quedan como foto, igual que si saliera hoy.
 */
export async function leaveStraySeasons(userId: string, now: Date): Promise<void> {
  const rows = await prisma.seasonMember.findMany({
    where: { userId, leftAt: null, disqualifiedAt: null, season: { finalizedAt: null, group: { members: { none: { userId, ...ACTIVE } } } } },
    select: { season: { select: { groupId: true } } },
  });
  for (const groupId of [...new Set(rows.map((r) => r.season.groupId))].sort()) {
    await prisma.$transaction(async (tx) => {
      await lockGroup(tx, groupId);
      await removeFromSeasons(tx, await lockOpenSeasons(tx, groupId), userId, { now });
    }, TX_OPTS);
  }
}

/**
 * Red de seguridad antes de borrar entrenamientos: si sigue compitiendo en una temporada abierta, quedaría en
 * cero en vez de como foto. No mira los grupos donde no hay nadie más, que se borran enteros.
 */
export async function assertNotCompeting(userId: string): Promise<void> {
  const open = await prisma.seasonMember.findMany({
    where: { userId, leftAt: null, disqualifiedAt: null, season: { finalizedAt: null, group: { members: { some: { userId: { not: userId }, ...ACTIVE } } } } },
    select: { seasonId: true },
  });
  if (open.length) throw new Error(`[delete-account] ${userId} sigue activo en ${open.map((o) => o.seasonId).join(", ")}`);
}
