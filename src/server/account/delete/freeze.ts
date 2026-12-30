import type { Prisma } from "@prisma/client";

// Sin `server-only` y sin importar `scoring`: lo usa `scoring/recompute.ts`, que también corre desde scripts con tsx.

/**
 * Al reabrir una temporada cerrada, quien borró su cuenta pasa a ser una foto ("como quien se fue"): ya no
 * tiene entrenamientos y recalcularla daría cero. A quien estaba descalificado también se lo da por ido: sigue
 * descalificado, y si después le devuelven los puntos no vuelve a competir.
 * Va dentro de la transacción de `reopenSeason`, que ya restó los premios, y ANTES del recálculo, que no toca las
 * filas de quien se fue y les pone el estado. El recálculo no alcanza solo: con la temporada terminada no mira el grupo.
 */
export async function freezeDeletedMembers(tx: Prisma.TransactionClient, seasonId: string): Promise<void> {
  const members = await tx.seasonMember.findMany({
    where: { seasonId, leftAt: null, user: { deletedAt: { not: null } } },
    select: { id: true, user: { select: { deletedAt: true } } },
  });
  for (const m of members) await tx.seasonMember.update({ where: { id: m.id }, data: { leftAt: m.user.deletedAt } });
}
