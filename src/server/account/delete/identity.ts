import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { DEFAULT_TZ } from "@/src/lib/time";
import { DELETED_EMAIL_DOMAIN } from "@/src/server/account/schemas";
import { DeleteAccountError } from "./errors";
import { photoFileKeys } from "./files";
import { sortGroups, type BlockingGroup, type GroupState } from "./info";

type Tx = Prisma.TransactionClient;

/** Correo interno de una cuenta borrada. `.invalid` está reservado (RFC 2606): nunca le llega nada a nadie. */
export const deletedEmail = (userId: string) => `deleted+${userId}@${DELETED_EMAIL_DOMAIN}`;

/** Notificaciones de otras personas que guardan su nombre adentro de `data`, no como `actor`. */
const namedIn = (userId: string): Prisma.NotificationWhereInput[] => [
  { type: "group_owner_changed", data: { path: "$.newOwnerId", equals: userId } },
  { type: "season_rules_changed", data: { path: "$.userId", equals: userId } }, // "descalificaron a…"
];

/** Lo que se borra entero y no necesita pasos previos. Se puede repetir. */
export async function wipeRelations(tx: Tx, userId: string): Promise<void> {
  await tx.device.deleteMany({ where: { userId } });
  await tx.notificationPreference.deleteMany({ where: { userId } });
  await tx.passwordResetToken.deleteMany({ where: { userId } });
  await tx.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] } });
  // "El grupo ahora es tuyo" es de quien lo recibió: queda, sin decir quién se fue.
  await tx.notification.updateMany({ where: { actorId: userId, recipientId: { not: userId }, type: "group_owner_changed" }, data: { actorId: null } });
  await tx.notification.deleteMany({ where: { OR: [{ recipientId: userId }, { actorId: userId }, ...namedIn(userId)] } });
  await tx.userBadge.deleteMany({ where: { userId } });
  await tx.userWeeklyGoal.deleteMany({ where: { userId } });
}

const BLOCKED: Record<BlockingGroup["why"], (name: string) => string> = {
  owner: (name) => `Sos dueño de ${name}. Antes de borrar tu cuenta, pasale el grupo a otra persona.`,
  "last-admin": (name) => `Sos el único admin de ${name}. Antes de borrar tu cuenta, nombrá a otro.`,
};

/** Los grupos de la persona, bloqueados y leídos con el bloqueo: en TiDB un `SELECT` común vería el estado de antes. */
export async function lockGroups(tx: Tx, ids: string[]): Promise<GroupState[]> {
  if (ids.length === 0) return [];
  const list = Prisma.join(ids);
  const groups = await tx.$queryRaw<{ id: string; name: string; ownerId: string | null }[]>`
    SELECT id, name, ownerId FROM \`Group\` WHERE id IN (${list}) ORDER BY id FOR UPDATE`;
  const members = await tx.$queryRaw<{ groupId: string; userId: string; role: "admin" | "member" }[]>`
    SELECT groupId, userId, role FROM GroupMember WHERE groupId IN (${list}) AND leftAt IS NULL AND status = 'accepted' FOR UPDATE`;
  return groups.map((g) => ({ ...g, members: members.filter((m) => m.groupId === g.id) }));
}

/**
 * Cierra la cuenta en una transacción: nadie más entra, el correo queda libre y no queda quién era.
 * Es lo primero que se escribe y el punto sin vuelta atrás. Lo único que lo puede frenar es un grupo que quedaría
 * sin nadie a cargo, y se mira acá adentro: si lanza, no cambió nada.
 * Devuelve las claves de su foto de perfil, que ya no están en ninguna fila; `null` si ya estaba cerrada.
 */
export async function closeAccount(userId: string, now: Date): Promise<{ photoKeys: string[] } | null> {
  const memberships = await prisma.groupMember.findMany({ where: { userId, leftAt: null, status: "accepted" }, select: { groupId: true } });
  return prisma.$transaction(
    async (tx) => {
      const groups = await lockGroups(tx, memberships.map((m) => m.groupId)); // mismo orden que `leaveGroup`: primero el grupo
      const [user] = await tx.$queryRaw<{ photoUrl: string | null; deletedAt: Date | null }[]>`
        SELECT photoUrl, deletedAt FROM User WHERE id = ${userId} FOR UPDATE`;
      if (!user || user.deletedAt) return null;
      const [blocked] = sortGroups(userId, groups).blocking;
      if (blocked) throw new DeleteAccountError(BLOCKED[blocked.why](blocked.name));

      await tx.group.updateMany({ where: { ownerId: userId }, data: { ownerId: null } });
      await wipeRelations(tx, userId);
      await tx.routine.updateMany({ where: { copiedFrom: { userId } }, data: { copiedFromUserName: null } }); // "basada en la de…"
      await tx.user.update({
        where: { id: userId },
        data: {
          email: deletedEmail(userId),
          passwordHash: "", // `verifyPassword` nunca acepta un hash vacío
          name: null,
          photoUrl: null,
          bio: null,
          weeklyGoal: 3,
          timezone: DEFAULT_TZ,
          timezoneSource: null,
          emailVerifiedAt: null,
          isActive: false, // ya la saca de búsquedas, listas, perfil, correos y recuperación
          deletedAt: now,
          updatedAt: now, // desde acá, la última vez que el repaso la miró
          tokenVersion: { increment: 1 }, // corta todas las sesiones
        },
      });
      return { photoKeys: photoFileKeys(user.photoUrl, { kind: "avatar", userId }) };
    },
    { timeout: 15_000, maxWait: 10_000 }
  );
}
