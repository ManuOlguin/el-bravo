import "server-only";
import { prisma } from "@/src/lib/db";
import type { PersonLike } from "@/src/lib/person";
import { localDateOf, zonedToUtc } from "@/src/lib/time";
import { standingsView } from "@/src/server/seasons/visibility";
import { classifySeasons } from "@/src/features/season/classify";
import { seasonSummarySelect, toSeasonSummary } from "@/src/features/season/summary";

export type MyGroupItem = {
  id: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  role: "admin" | "member";
  today: string; // fecha local en la zona del grupo
  /** Quiénes entrenaron hoy (día del grupo), en orden de llegada al grupo. */
  trainedToday: PersonLike[];
  season: { id: string; name: string; endDate: string; state: "live" | "unpublished"; joined: boolean; rank: number | null; /** Siempre propios. */ points: number | null } | null;
};

/** Mis grupos vigentes, con mi puesto y quién entrenó hoy. Sin puntos ajenos, códigos ni emails. */
export async function getMyGroups(userId: string, now: Date = new Date()): Promise<MyGroupItem[]> {
  const rows = await prisma.groupMember.findMany({
    where: { userId, leftAt: null, status: "accepted" },
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
    select: {
      role: true,
      group: {
        select: {
          id: true,
          name: true,
          description: true,
          photoUrl: true,
          timezone: true,
          members: {
            where: { leftAt: null, status: "accepted" },
            orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
            select: { userId: true, user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } } },
          },
          seasons: { select: seasonSummarySelect, orderBy: [{ startDate: "desc" }, { id: "asc" }] },
        },
      },
    },
  });
  if (!rows.length) return [];

  const starts = rows.map((r) => zonedToUtc(localDateOf(now, r.group.timezone), "00:00", r.group.timezone).getTime());
  const activities = await prisma.activity.findMany({
    where: { userId: { in: [...new Set(rows.flatMap((r) => r.group.members.map((m) => m.userId)))] }, user: { deletedAt: null }, startedAt: { gte: new Date(Math.min(...starts)), lte: now } },
    select: { userId: true, startedAt: true },
  });

  return Promise.all(
    rows.map(async ({ role, group }, i) => {
      const { current } = classifySeasons(group.seasons.map((s) => toSeasonSummary(s, userId, group.timezone, now)));
      const live = current?.status === "active";
      const view = current && live && current.joined ? await standingsView({ seasonId: current.id, viewerId: userId, now }) : null;
      const trained = new Set(activities.filter((a) => a.startedAt.getTime() >= starts[i]).map((a) => a.userId));
      return {
        id: group.id,
        name: group.name,
        description: group.description,
        photoUrl: group.photoUrl,
        role,
        today: localDateOf(now, group.timezone),
        trainedToday: group.members.filter((m) => trained.has(m.userId)).map((m) => m.user),
        season: current ? { id: current.id, name: current.name, endDate: current.endDate, state: live ? "live" : "unpublished", joined: current.joined, rank: view?.me?.rank ?? null, points: view?.me?.points ?? null } : null,
      } satisfies MyGroupItem;
    })
  );
}
