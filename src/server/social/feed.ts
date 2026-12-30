import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { addWeeks, weekKeyOf, zonedToUtc } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import { fallbackHistory, goalForWeek } from "@/src/server/stats/goal";
import { weekCountsDays } from "@/src/server/stats/week";
import { weekCountsDaysFrom } from "@/src/server/stats/week-config";
import { followingIds } from "./follows";
import { getReactionSummaries } from "./reactions";
import type { ReactionSummary } from "./reaction-types";
import { weekMetActivityId } from "./week-met";

export type FeedPhoto = { id: string; url: string; thumbUrl: string | null };

export type FeedItem = {
  activityId: string;
  user: { id: string; name: string | null; photoUrl: string | null; deletedAt?: Date | null };
  categoryName: string;
  /** Para el dibujo de la actividad. */
  categorySlug: string;
  /** Nombre de la rutina o, si no hay, el de la actividad. */
  title: string;
  startedAt: Date;
  durationMinutes: number;
  /** Todas las fotos listas, en orden. */
  photos: FeedPhoto[];
  /** Con este entrenamiento cumplió su semana. */
  metWeek: boolean;
  /** Lo que escribió para sus amigos. */
  publicNote: string | null;
  reactions: ReactionSummary;
};

const feedSelect = {
  id: true,
  startedAt: true,
  durationMinutes: true,
  publicNote: true,
  customCategoryName: true,
  user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } },
  activityCategory: { select: { slug: true, name: true } },
  routine: { select: { name: true } },
  media: { where: { status: "ready" }, orderBy: [{ position: "asc" }, { uploadedAt: "asc" }], select: { id: true, url: true, thumbUrl: true } },
} satisfies Prisma.ActivitySelect; // sin `notes` a propósito: la privada no sale de su dueño

type Row = Prisma.ActivityGetPayload<{ select: typeof feedSelect }>;

/**
 * Ids de `rows` con los que su autor cumplió la semana, en su zona. Usa la misma cuenta que "Tu semana"
 * (`getUserStats`): el objetivo que valía esa semana y, desde el corte, días distintos.
 */
export async function weekMetIds(rows: { id: string; userId: string; startedAt: Date }[]): Promise<Set<string>> {
  if (rows.length === 0) return new Set();
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.userId))] } },
    select: { id: true, timezone: true, weeklyGoal: true, weeklyGoals: { select: { effectiveFrom: true, goal: true } } },
  });
  const authors = users.map((u) => ({ ...u, weeks: [...new Set(rows.filter((r) => r.userId === u.id).map((r) => weekKeyOf(r.startedAt, u.timezone)))] }));
  const activities = await prisma.activity.findMany({
    where: {
      OR: authors.flatMap(({ id, timezone, weeks }) =>
        weeks.map((w) => ({ userId: id, startedAt: { gte: zonedToUtc(w, "00:00", timezone), lt: zonedToUtc(addWeeks(w, 1), "00:00", timezone) } }))
      ),
    },
    select: { id: true, userId: true, startedAt: true },
  });
  const cut = weekCountsDaysFrom();
  const met = authors.flatMap(({ id, timezone, weeklyGoal, weeklyGoals, weeks }) => {
    const history = weeklyGoals.length ? weeklyGoals : fallbackHistory(weeklyGoal);
    return weeks.map((week) =>
      weekMetActivityId(
        activities.filter((a) => a.userId === id && weekKeyOf(a.startedAt, timezone) === week),
        goalForWeek(history, week),
        timezone,
        weekCountsDays(week, cut)
      )
    );
  });
  return new Set(met.filter((id): id is string => id !== null));
}

async function toItems(rows: Row[], viewerId: string): Promise<FeedItem[]> {
  const [reactions, metWeek] = await Promise.all([
    getReactionSummaries(
      rows.map((r) => r.id),
      viewerId
    ),
    weekMetIds(rows.map((r) => ({ id: r.id, userId: r.user.id, startedAt: r.startedAt }))),
  ]);
  return rows.map((r) => ({
    activityId: r.id,
    user: r.user,
    categoryName: categoryLabel(r),
    categorySlug: r.activityCategory.slug,
    title: r.routine?.name ?? categoryLabel(r),
    startedAt: r.startedAt,
    durationMinutes: r.durationMinutes,
    photos: r.media,
    metWeek: metWeek.has(r.id),
    publicNote: r.publicNote,
    reactions: reactions.get(r.id) ?? [],
  }));
}

/** Cursor opaco "<startedAt ISO>|<id>". */
function encodeCursor(r: { startedAt: Date; id: string }) {
  return `${r.startedAt.toISOString()}|${r.id}`;
}
function decodeCursor(cursor: string | undefined): { startedAt: Date; id: string } | null {
  if (!cursor) return null;
  const i = cursor.indexOf("|");
  if (i < 0) return null;
  const startedAt = new Date(cursor.slice(0, i));
  const id = cursor.slice(i + 1);
  return Number.isNaN(startedAt.getTime()) || !id ? null : { startedAt, id };
}

/** Actividades de la gente que el viewer SIGUE + las propias, por `startedAt` desc. Nunca expone notas. */
export async function getFriendsFeed(
  viewerId: string,
  opts: { cursor?: string; limit?: number; /** A quiénes sigue, si ya se pidió. */ following?: string[] | Promise<string[]> }
): Promise<{ items: FeedItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const authors = [viewerId, ...(await (opts.following ?? followingIds(viewerId)))];
  const c = decodeCursor(opts.cursor);
  const rows = await prisma.activity.findMany({
    where: {
      userId: { in: authors },
      user: { isActive: true },
      ...(c ? { OR: [{ startedAt: { lt: c.startedAt } }, { startedAt: c.startedAt, id: { lt: c.id } }] } : {}),
    },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: feedSelect,
  });
  const page = rows.slice(0, limit);
  return {
    items: await toItems(page, viewerId),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
  };
}
