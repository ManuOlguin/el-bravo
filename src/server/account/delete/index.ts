import "server-only";
import { prisma } from "@/src/lib/db";
import { AuthError } from "@/src/server/auth/errors";
import { GroupError, leaveGroup } from "@/src/server/groups/membership";
import { purgeContent } from "./content";
import { deleteFiles, deleteFolders, photoFileKeys } from "./files";
import { lockGroups, wipeRelations } from "./identity";
import { assertNotCompeting, leaveStraySeasons, settleEndedSeasons } from "./seasons";

export { DeleteAccountError } from "./errors";
export { closeAccount } from "./identity";
export { getDeleteAccountInfo, type BlockingGroup, type DeleteAccountInfo } from "./info";

type Opts = { now?: Date; backoffMs?: number };
const ACTIVE = { leftAt: null, status: "accepted" } as const;
/** Una subida pedida antes de cerrar la cuenta puede terminar después: sus carpetas se miran durante un mes. */
const WATCH_MS = 30 * 86_400_000;
const PER_RUN = 20;

/**
 * Borra el grupo si no queda nadie más, primero sus archivos: la fila es lo único que dice dónde están. Todo con el
 * grupo bloqueado: quien quiera entrar espera, y no puede quedar un grupo vivo sin su foto.
 */
async function deleteIfAlone(userId: string, groupId: string, opts: Opts): Promise<"deleted" | "pending" | "others"> {
  return prisma.$transaction(
    async (tx) => {
      const [group] = await lockGroups(tx, [groupId]);
      if (!group) return "deleted"; // el repaso y la acción a la vez: ya lo borró el otro
      if (!group.members.some((m) => m.userId === userId)) return "others"; // ya salió: `leaveGroup` lo confirma
      if (group.members.length > 1) return "others";
      const { photoUrl } = await tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { photoUrl: true } });
      const target = { kind: "group", groupId } as const;
      const rest = await deleteFiles(photoFileKeys(photoUrl, target), opts);
      if (rest.length || !(await deleteFolders([target], opts))) return "pending";
      await tx.group.delete({ where: { id: groupId } });
      return "deleted";
    },
    { timeout: 60_000, maxWait: 10_000 } // borra archivos adentro, con reintentos
  );
}

/** Sale de cada grupo por el camino de siempre, o lo borra si está sola. Devuelve cuántos no pudo cerrar. */
async function leaveAllGroups(userId: string, now: Date, opts: Opts): Promise<number> {
  const rows = await prisma.groupMember.findMany({ where: { userId, ...ACTIVE }, orderBy: { groupId: "asc" }, select: { groupId: true } });
  let pending = 0;
  for (const { groupId } of rows) {
    const result = await deleteIfAlone(userId, groupId, opts);
    if (result === "pending") pending++;
    if (result !== "others") continue;
    try {
      await leaveGroup(userId, groupId, { now, deleteIfAlone: false });
    } catch (e) {
      if (e instanceof GroupError) pending++; // recién quedó sola: el repaso lo borra con sus archivos
      else if (!(e instanceof AuthError && e.code === "NOT_FOUND")) throw e; // el otro ya la sacó de este grupo
    }
  }
  return pending;
}

/**
 * Lo que sigue a `closeAccount`: temporadas, grupos, contenido y archivos, en ese orden. Se puede repetir y sigue por
 * donde quedó. No lanza: devuelve `true` si no quedó nada y, si no, lo termina el repaso diario.
 */
export async function finishDeletedAccount(userId: string, opts: Opts & { photoKeys?: string[] } = {}): Promise<boolean> {
  const now = opts.now ?? new Date();
  try {
    await settleEndedSeasons(userId, now);
    const groups = await leaveAllGroups(userId, now, opts);
    await leaveStraySeasons(userId, now);
    await assertNotCompeting(userId);
    await prisma.$transaction((tx) => wipeRelations(tx, userId)); // lo que haya entrado mientras se cerraba
    const { pending } = await purgeContent(userId, opts);
    const photo = await deleteFiles(opts.photoKeys ?? [], opts);
    const folders = await deleteFolders([{ kind: "avatar", userId }, { kind: "report", userId }], opts);
    const done = groups + pending + photo.length === 0 && folders;
    if (!done) console.error("[delete-account] quedó algo para el repaso", userId);
    return done;
  } catch (e) {
    console.error("[delete-account] lo termina el repaso", userId, e);
    return false;
  }
}

/**
 * Para el cron diario: termina las cuentas borradas a las que les quedó algo y vuelve a mirar las carpetas de las
 * recientes. Empieza por las que hace más que no mira (`updatedAt`), así una trabada no tapa a las demás.
 */
export async function resumeDeletedAccounts(opts: Opts = {}): Promise<{ checked: number; pending: number }> {
  const now = opts.now ?? new Date();
  const users = await prisma.user.findMany({
    where: {
      deletedAt: { not: null },
      OR: [
        { deletedAt: { gte: new Date(now.getTime() - WATCH_MS) } },
        { activities: { some: {} } },
        { routines: { some: {} } },
        { problemReports: { some: {} } },
        { notifications: { some: {} } },
        { notificationsActed: { some: {} } },
        { following: { some: {} } },
        { followers: { some: {} } },
        { reactions: { some: {} } },
        { devices: { some: {} } },
        { badges: { some: {} } },
        { groupMembers: { some: ACTIVE } },
      ],
    },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: PER_RUN,
    select: { id: true },
  });
  let pending = 0;
  for (const { id } of users) {
    await prisma.user.update({ where: { id }, data: { updatedAt: now } });
    if (!(await finishDeletedAccount(id, opts))) pending++;
  }
  return { checked: users.length, pending };
}
