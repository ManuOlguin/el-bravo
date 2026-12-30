import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { ACTIVE_MEMBERSHIP } from "@/src/server/social/follows";

export type Audience = { names: { id: string; name: string | null; photoUrl: string | null }[]; total: number };

/** Quiénes ven los entrenamientos de esta persona: seguidores y compañeros de grupo. Misma regla que `canViewUserActivities`. */
export async function getAudience(userId: string, take = 2): Promise<Audience> {
  const where: Prisma.UserWhereInput = {
    id: { not: userId },
    isActive: true,
    OR: [
      { following: { some: { followingId: userId } } },
      { groupMembers: { some: { ...ACTIVE_MEMBERSHIP, group: { members: { some: { userId, ...ACTIVE_MEMBERSHIP } } } } } },
    ],
  };
  const [total, names] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], take, select: { id: true, name: true, photoUrl: true } }),
  ]);
  return { names, total };
}
