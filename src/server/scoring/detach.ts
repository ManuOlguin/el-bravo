import { prisma } from "@/src/lib/db";

/** Suelta los puntos de los entrenamientos: `ScoreEntry.activity` borra en cascada y se perdería el detalle. */
export async function detachScores(userId: string): Promise<void> {
  await prisma.scoreEntry.updateMany({ where: { userId, activityId: { not: null } }, data: { activityId: null } });
}
