import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { AuthError } from "@/src/server/auth/errors";
import { awardBadges } from "@/src/server/badges/award";
import { notify } from "@/src/server/notifications";
import { ACTIVE_MEMBERSHIP, SocialError } from "./follows";
import { emojiFromKey, emojiKey, MAX_DISTINCT_REACTIONS, REACTION_CAP_MESSAGE, type ReactionEmoji, type ReactionSummary } from "./reaction-types";

export { REACTION_EMOJIS, type ReactionEmoji, type ReactionSummary } from "./reaction-types";

/** El viewer puede ver (y reaccionar a) una actividad si es suya, si sigue al dueño o si comparten un grupo. Lo de una cuenta cerrada no lo ve nadie. */
export async function canViewUserActivities(viewerId: string, ownerId: string): Promise<boolean> {
  if (!(await prisma.user.count({ where: { id: ownerId, deletedAt: null } }))) return false;
  if (viewerId === ownerId) return true;
  const [follows, sharedGroup] = await Promise.all([
    prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewerId, followingId: ownerId } }, select: { followerId: true } }),
    prisma.group.findFirst({
      where: {
        AND: [
          { members: { some: { userId: viewerId, ...ACTIVE_MEMBERSHIP } } },
          { members: { some: { userId: ownerId, ...ACTIVE_MEMBERSHIP } } },
        ],
      },
      select: { id: true },
    }),
  ]);
  return !!follows || !!sharedGroup;
}

/**
 * Resúmenes de reacciones de varias actividades en UNA query (sin N+1).
 * Orden: la más usada primero; a igual cantidad, la que se puso antes.
 */
export async function getReactionSummaries(activityIds: string[], viewerId: string): Promise<Map<string, ReactionSummary>> {
  const result = new Map<string, ReactionSummary>(activityIds.map((id) => [id, []]));
  if (activityIds.length === 0) return result;
  const rows = await prisma.reaction.findMany({
    where: { activityId: { in: activityIds }, user: { deletedAt: null } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { activityId: true, emoji: true, userId: true, user: { select: { name: true, photoUrl: true } } },
  });
  const grouped = new Map<string, Map<ReactionEmoji, ReactionSummary[number]>>();
  for (const r of rows) {
    const emoji = emojiFromKey(r.emoji);
    if (!emoji) continue; // una clave que ya no está en el catálogo
    const byEmoji = grouped.get(r.activityId) ?? new Map();
    grouped.set(r.activityId, byEmoji);
    const s = byEmoji.get(emoji) ?? { emoji, count: 0, mine: false, users: [] };
    byEmoji.set(emoji, s);
    s.count++;
    if (r.userId === viewerId) s.mine = true;
    s.users.push({ id: r.userId, name: r.user.name, photoUrl: r.user.photoUrl });
  }
  // `sort` es estable: a igual cantidad queda el orden de llegada, que es el del `Map`.
  for (const [activityId, byEmoji] of grouped) result.set(activityId, [...byEmoji.values()].sort((a, b) => b.count - a.count));
  return result;
}

/**
 * Si la reacción existe la borra; si no, la crea (y avisa al dueño, una vez por persona y entrenamiento).
 * Un entrenamiento admite hasta `MAX_DISTINCT_REACTIONS` emojis distintos: sumarse a uno que ya está siempre se puede.
 */
export async function toggleReaction(viewerId: string, activityId: string, emoji: ReactionEmoji): Promise<ReactionSummary> {
  const activity = await prisma.activity.findUnique({ where: { id: activityId }, select: { userId: true } });
  if (!activity) throw new AuthError("NOT_FOUND");
  if (!(await canViewUserActivities(viewerId, activity.userId))) throw new AuthError("FORBIDDEN");

  const key = emojiKey(emoji);
  const write = () => prisma.$transaction(async (tx) => {
    // Bloquea el entrenamiento: dos personas que suman a la vez el emoji 12 y el 13 se ordenan.
    await tx.$queryRaw`SELECT id FROM \`Activity\` WHERE id = ${activityId} FOR UPDATE`;
    const removed = await tx.reaction.deleteMany({ where: { activityId, userId: viewerId, emoji: key } });
    if (removed.count > 0) return false;
    // Con bloqueo: en TiDB un `SELECT` común vería el estado de antes de esperar, sin lo que sumó la otra persona.
    const used = await tx.$queryRaw<{ emoji: string; userId: string }[]>`SELECT emoji, userId FROM Reaction WHERE activityId = ${activityId} FOR UPDATE`;
    const closed = await tx.user.findMany({ where: { id: { in: used.map((u) => u.userId) }, deletedAt: { not: null } }, select: { id: true } });
    const gone = new Set(closed.map((u) => u.id));
    // Lo de una cuenta cerrada, y una clave que salió del catálogo, no se ve: tampoco ocupa lugar.
    const shown = new Set(used.filter((u) => !gone.has(u.userId) && emojiFromKey(u.emoji)).map((u) => u.emoji));
    if (shown.size >= MAX_DISTINCT_REACTIONS && !shown.has(key)) throw new SocialError(REACTION_CAP_MESSAGE);
    const { count } = await tx.reaction.createMany({ data: [{ activityId, userId: viewerId, emoji: key }], skipDuplicates: true });
    return count > 0;
  });
  // Un choque pasajero con otra escritura deshace todo: se prueba una vez más antes de decir que salió mal.
  const created = await write().catch((e) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return write();
    throw e;
  });

  if (created && activity.userId !== viewerId) {
    try {
      await notify({
        recipientIds: [activity.userId],
        type: "reaction_received",
        actorId: viewerId,
        activityId,
        data: { emoji },
        // Sin el emoji: una por persona y entrenamiento. Con el emoji adentro, la collation de la columna
        // (`utf8mb4_unicode_ci`) ya las trataba como la misma clave.
        dedupeKey: (recipientId) => `reaction:${activityId}:${viewerId}:${recipientId}`,
      });
    } catch (e) {
      console.error("[notify reaction_received]", e);
    }
  }
  // Suma (o resta) en las insignias de los dos: quien reacciona y quien entrenó.
  if (activity.userId !== viewerId) await Promise.all([awardBadges(viewerId, "reactions"), awardBadges(activity.userId, "reactions")]);
  return (await getReactionSummaries([activityId], viewerId)).get(activityId) ?? [];
}
