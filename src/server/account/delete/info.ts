import "server-only";
import { prisma } from "@/src/lib/db";

const ACTIVE = { leftAt: null, status: "accepted" } as const;

export type GroupRef = { id: string; name: string };
/** `owner`: es tuyo. `last-admin`: no tiene dueño y sos quien lo administra. */
export type BlockingGroup = GroupRef & { why: "owner" | "last-admin" };
export type DeleteAccountInfo = {
  /** Grupos con más gente que quedarían sin nadie a cargo: hay que resolverlos antes. */
  blocking: BlockingGroup[];
  /** Grupos donde no queda nadie más: se borran con tu cuenta. */
  soloGroups: GroupRef[];
};
export type GroupState = GroupRef & { ownerId: string | null; members: { userId: string; role: "admin" | "member" }[] };

/** Pura: la usan la pantalla y `closeAccount`, que vuelve a mirar con los grupos bloqueados. `members`: solo los vigentes. */
export function sortGroups(userId: string, groups: GroupState[]): DeleteAccountInfo {
  const info: DeleteAccountInfo = { blocking: [], soloGroups: [] };
  for (const { id, name, ownerId, members } of groups) {
    const me = members.find((m) => m.userId === userId);
    const others = members.filter((m) => m.userId !== userId);
    if (!me) continue;
    if (others.length === 0) info.soloGroups.push({ id, name });
    else if (ownerId === userId) info.blocking.push({ id, name, why: "owner" });
    else if (!ownerId && me.role === "admin" && !others.some((o) => o.role === "admin")) info.blocking.push({ id, name, why: "last-admin" });
  }
  return info;
}

export async function getDeleteAccountInfo(userId: string): Promise<DeleteAccountInfo> {
  const groups = await prisma.group.findMany({
    where: { members: { some: { userId, ...ACTIVE } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, ownerId: true, members: { where: ACTIVE, select: { userId: true, role: true } } },
  });
  return sortGroups(userId, groups);
}
