import "server-only";
/** Lo que los perfiles muestran y `getPublicProfile` no trae. */
import { prisma } from "@/src/lib/db";
import { SEASON_AWARD_INFO, isSeasonAwardType } from "@/src/server/scoring/awards";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import { standingsView } from "@/src/server/seasons/visibility";
import { ACTIVE_MEMBERSHIP, type UserSummary } from "@/src/server/social/follows";

const face = { id: true, name: true, photoUrl: true } as const;

export type MutualFollowers = { count: number; top: UserSummary[] };

/**
 * "Seguidores en común": quienes siguen a `subjectId` y a quienes vos (`viewerId`) seguís.
 * El total y los tres que la siguen hace menos. Sin vos, sin cuentas inactivas ni cerradas.
 */
export async function getMutualFollowers(viewerId: string, subjectId: string): Promise<MutualFollowers> {
  if (viewerId === subjectId) return { count: 0, top: [] };
  const where = {
    followingId: subjectId,
    followerId: { not: viewerId },
    following: { isActive: true, deletedAt: null },
    follower: { isActive: true, deletedAt: null, followers: { some: { followerId: viewerId } } },
  };
  const [count, top] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({ where, orderBy: [{ createdAt: "desc" }, { followerId: "asc" }], take: 3, select: { follower: { select: face } } }),
  ]);
  return { count, top: top.map((t) => t.follower) };
}

/** Cuántas personas hay en cada grupo. */
export async function getGroupSizes(groupIds: string[]): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map();
  const rows = await prisma.groupMember.groupBy({ by: ["groupId"], where: { groupId: { in: groupIds }, ...ACTIVE_MEMBERSHIP }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.groupId, r._count._all]));
}

/** El `slug` de la actividad de cada entrenamiento: con eso se elige el dibujo. */
export async function getSportsOf(activityIds: string[]): Promise<Map<string, string>> {
  if (activityIds.length === 0) return new Map();
  const rows = await prisma.activity.findMany({ where: { id: { in: activityIds } }, select: { id: true, activityCategory: { select: { slug: true } } } });
  return new Map(rows.map((r) => [r.id, r.activityCategory.slug]));
}

export type SeasonTogether = {
  groupId: string;
  groupName: string;
  seasonName: string;
  /** Cuántos compiten, con quien mira incluido. */
  total: number;
  viewer: { rank: number | null; points: number | null };
  subject: { rank: number | null; points: number | null };
};

/** Temporadas en curso donde compiten los dos. Para el perfil propio, `subjectId === viewerId`. */
export async function getSeasonsTogether(viewerId: string, subjectId: string, now: Date = new Date()): Promise<SeasonTogether[]> {
  const groups = await prisma.group.findMany({
    where: { AND: [{ members: { some: { userId: viewerId, ...ACTIVE_MEMBERSHIP } } }, { members: { some: { userId: subjectId, ...ACTIVE_MEMBERSHIP } } }] },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      timezone: true,
      seasons: { where: { finalizedAt: null }, orderBy: [{ startDate: "asc" }, { id: "asc" }], select: { id: true, name: true, startDate: true, endDate: true, finalizedAt: true } },
    },
  });
  const active = groups.flatMap((g) => g.seasons.filter((s) => statusOfDbSeason({ ...s, group: { timezone: g.timezone } }, now) === "active").map((s) => ({ g, s })));
  const cards = await Promise.all(
    active.map(async ({ g, s }): Promise<SeasonTogether | null> => {
      const view = await standingsView({ seasonId: s.id, viewerId });
      const subject = subjectId === viewerId ? view.me : view.rows.find((r) => r.userId === subjectId);
      if (view.me?.state !== "active" || subject?.state !== "active") return null; // «Se fue» y «Descalificado» no compiten
      return {
        groupId: g.id,
        groupName: g.name,
        seasonName: s.name,
        total: view.rows.length,
        viewer: { rank: view.me.rank, points: view.me.points },
        subject: { rank: subject.rank, points: subject.points },
      };
    })
  );
  return cards.filter((c) => c !== null);
}

export type AwardWon = { id: string; name: string; seasonName: string };

/** Premios de temporadas con los resultados publicados. En tu perfil, todos los tuyos, aunque ya no estés en el grupo; en uno ajeno, solo de grupos en común. */
export async function getAwardsWon(viewerId: string, userId: string): Promise<AwardWon[]> {
  const rows = await prisma.seasonAwardWinner.findMany({
    where: {
      userId,
      seasonAward: { season: { resultsPublishedAt: { not: null }, ...(viewerId === userId ? {} : { group: { members: { some: { userId: viewerId, ...ACTIVE_MEMBERSHIP } } } }) } },
    },
    orderBy: { seasonAward: { season: { endDate: "desc" } } },
    select: { id: true, seasonAward: { select: { awardType: true, season: { select: { name: true } } } } },
  });
  return rows.flatMap((r) => {
    const { awardType, season } = r.seasonAward;
    return isSeasonAwardType(awardType) ? [{ id: r.id, name: SEASON_AWARD_INFO[awardType].name, seasonName: season.name }] : [];
  });
}
