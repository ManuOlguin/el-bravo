import "server-only";
/** Datos de la página del grupo. Sin `inviteCode`, emails ni notas. La tabla sale de `getSeasonBoard`. */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { addDays, localDateOf, weekKeyOfLocalDate, zonedToUtc } from "@/src/lib/time";
import { getGroupForMember, type GroupDTO } from "@/src/server/groups/queries";
import { getWeekRewards, type SeenWeek } from "@/src/features/workout/server/points";
import { categoryLabel } from "@/src/server/activities/category-label";
import { weekTarget } from "@/src/server/scoring/compute";
import { finalizeSeasonIfDue } from "@/src/server/seasons/lifecycle";
import { standingsView, visibleActivityPoints } from "@/src/server/seasons/visibility";
import { getReactionSummaries } from "@/src/server/social/reactions";
import type { ReactionSummary } from "@/src/server/social/reaction-types";
import { seasonSummarySelect, toSeasonSummary, type SeasonSummaryRow } from "@/src/features/season/summary";
import { averagePoints, type Board } from "@/src/features/season/board";
import { entryDay, getOpenedBy, getSeasonBoard, isCounted } from "@/src/features/season/board-data";
import { classifySeasons } from "@/src/features/season/classify";
import type { OpenedBy, SeasonSummary } from "@/src/features/season/types";
import { winnersOf } from "@/src/features/season/winners";
import type { PersonLike } from "@/src/lib/person";
import type { Who } from "@/src/components/ui/who";
import { sumLine, weekLines, type WeekLine } from "./week-account";

export type { SeasonSummary } from "@/src/features/season/types";

export type PastSeasonSummary = SeasonSummary & {
  winners: { who: Who; points: number }[];
  myRank: number | null;
};

export type MyWeek = {
  weekKey: string;
  daysTrained: number;
  target: number;
  /** Lunes a domingo, en la zona del grupo. `count` = entrenamientos cargados; `counted` = el día suma en la temporada. */
  days: { date: string; count: number; counted: boolean }[];
  /** De dónde sale cada punto de la semana, y la suma ("26 + 20 = 46"; null con menos de dos sumandos). */
  lines: WeekLine[];
  points: number;
  sum: string | null;
};

export type GroupFeedItem = {
  id: string;
  user: PersonLike;
  title: string;
  startedAt: Date;
  durationMinutes: number;
  /** Puntos en la temporada de ESTE grupo donde cayó (null si no puntuó en ninguna). */
  points: number | null;
  /** La temporada donde sumó esos puntos. */
  seasonName: string | null;
  /** La semana que cumplió con este entrenamiento: va en su propia fila, nunca adentro de `points`. */
  week: (Pick<SeenWeek, "met" | "points" | "bonus"> & { seasonName: string }) | null;
  photoUrl: string | null;
  thumbUrl: string | null;
  /** Lo que escribió para sus amigos. */
  publicNote: string | null;
  reactions: ReactionSummary;
};

/** `rank` solo el día en que entró: después ya no es "el puesto en que arrancó". */
export type GroupJoin = { user: PersonLike; joinedAt: Date; since: string; rank: number | null };

/** `joins`: quiénes entraron esta semana, con la temporada en juego. Solo en la primera página. */
export type GroupFeedPage = { items: GroupFeedItem[]; nextCursor: string | null; joins?: GroupJoin[] };

export type GroupPageData = {
  group: GroupDTO;
  viewer: { id: string; role: "admin" | "member"; timezone: string };
  today: string; // fecha local en la zona del grupo
  current: SeasonSummary | null; // activa, o terminada sin publicar
  upcoming: SeasonSummary | null;
  past: PastSeasonSummary[]; // finalizadas y publicadas, más recientes primero
  /** La última publicada, si no hay otra en juego, por publicar ni por empezar: es la que muestra el módulo. */
  published: PastSeasonSummary | null;
  /** De `current` o de `published`. Null si no hay, o si el viewer todavía no puede ver los resultados. */
  board: Board | null;
  /** Quién abrió los resultados de `current`, mientras estén sin publicar. */
  openedBy: OpenedBy | null;
  average: number | null;
  /** Nombres del catálogo activo, para "Qué actividades cuentan". */
  categoryNames: string[];
  myWeek: MyWeek | null;
  feed: GroupFeedPage;
};

const FEED_PAGE = 20;

async function loadSeasons(groupId: string) {
  return prisma.season.findMany({ where: { groupId }, select: seasonSummarySelect, orderBy: [{ startDate: "desc" }, { id: "asc" }] });
}

/** Respaldo del cron (D3): finaliza las temporadas `auto` que ya terminaron. Devuelve si cambió algo. */
async function finalizeDue(rows: SeasonSummaryRow[], timezone: string, viewerId: string, now: Date) {
  let changed = false;
  for (const row of rows) {
    if (row.finalizedAt || row.resultsReveal !== "auto") continue;
    if (toSeasonSummary(row, viewerId, timezone, now).status !== "ended") continue;
    if (await finalizeSeasonIfDue(row.id, now)) changed = true;
  }
  return changed;
}

async function getMyWeek(current: SeasonSummary, viewerId: string, timezone: string, now: Date): Promise<MyWeek> {
  const weekKey = weekKeyOfLocalDate(localDateOf(now, timezone));
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekKey, i));
  const [activities, entries] = await Promise.all([
    prisma.activity.findMany({
      where: { userId: viewerId, startedAt: { gte: zonedToUtc(weekKey, "00:00", timezone), lt: zonedToUtc(addDays(weekKey, 7), "00:00", timezone) } },
      select: { startedAt: true },
    }),
    prisma.scoreEntry.findMany({
      where: { seasonId: current.id, userId: viewerId, weekKey },
      orderBy: [{ activity: { startedAt: "asc" } }, { id: "asc" }],
      select: {
        kind: true,
        points: true,
        reason: true,
        detail: true,
        activity: { select: { startedAt: true, durationMinutes: true, customCategoryName: true, activityCategory: { select: { slug: true, name: true } } } },
      },
    }),
  ]);
  const count = new Map<string, number>();
  for (const a of activities) {
    const d = localDateOf(a.startedAt, timezone);
    count.set(d, (count.get(d) ?? 0) + 1);
  }
  // Un día suma si sus actividades no quedaron afuera (por categoría o por no llegar al mínimo): lo decide el motor.
  const counted = new Set<string>();
  for (const e of entries) {
    const day = e.kind === "workout" && isCounted(e.reason) ? entryDay(e.detail) : null;
    if (day) counted.add(day);
  }
  const lines = weekLines(
    entries.map((e) => ({
      ...e,
      activity: e.activity ? { day: localDateOf(e.activity.startedAt, timezone), label: categoryLabel(e.activity), minutes: e.activity.durationMinutes } : null,
    })),
    current.rules.minDailyMinutes
  );
  return {
    weekKey,
    daysTrained: counted.size,
    target: weekTarget(current, weekKey),
    days: dates.map((date) => ({ date, count: count.get(date) ?? 0, counted: counted.has(date) })),
    lines,
    points: lines.reduce((s, l) => s + l.points, 0),
    sum: sumLine(lines),
  };
}

/** Quiénes entraron en los últimos 7 días. El creador no "entró". */
async function getRecentJoins(groupId: string, current: SeasonSummary | null, board: Board | null, timezone: string, now: Date): Promise<GroupJoin[]> {
  if (!current || current.status !== "active") return [];
  const { createdAt } = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { createdAt: true } });
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const justCreated = new Date(createdAt.getTime() + 60_000);
  const rows = await prisma.groupMember.findMany({
    where: { groupId, leftAt: null, status: "accepted", joinedAt: { gt: weekAgo > justCreated ? weekAgo : justCreated, lte: now } },
    orderBy: [{ joinedAt: "desc" }, { id: "asc" }],
    select: { joinedAt: true, user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } } },
  });
  const today = localDateOf(now, timezone);
  return rows.map((r) => ({
    user: r.user,
    joinedAt: r.joinedAt,
    since: current.startDate,
    rank: localDateOf(r.joinedAt, timezone) === today ? (board?.rows.find((x) => x.who.id === r.user.id)?.rank ?? null) : null,
  }));
}

export async function getGroupPageData(
  groupId: string,
  viewer: { id: string; timezone: string },
  opts: { now?: Date } = {}
): Promise<GroupPageData> {
  const now = opts.now ?? new Date();
  const group = await getGroupForMember(groupId, viewer.id); // lanza NOT_FOUND / FORBIDDEN
  const tz = group.timezone;

  let rows = await loadSeasons(groupId);
  if (await finalizeDue(rows, tz, viewer.id, now)) rows = await loadSeasons(groupId);
  const summaries = rows.map((r) => toSeasonSummary(r, viewer.id, tz, now));
  const { current, upcoming, past } = classifySeasons(summaries);

  const today = localDateOf(now, tz);
  const lastPublished = !current && !upcoming ? (past[0] ?? null) : null;
  const shown = current ?? lastPublished;
  const [board, openedBy, pastViews, myWeek, feed, categories] = await Promise.all([
    shown ? getSeasonBoard(shown, viewer.id, now) : Promise.resolve(null),
    getOpenedBy(current, viewer.id),
    Promise.all(past.map((p) => standingsView({ seasonId: p.id, viewerId: viewer.id, now }))),
    current && current.status === "active" && current.joined ? getMyWeek(current, viewer.id, tz, now) : Promise.resolve(null),
    getGroupFeed(groupId, viewer.id, { limit: FEED_PAGE, now }, { group, seasons: rows.map((r) => ({ id: r.id, name: r.name })) }),
    prisma.activityCategory.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } }),
  ]);
  const joins = await getRecentJoins(groupId, current, board, tz, now);
  const pastWithWinners = past.map((p, i) => ({
    ...p,
    winners: winnersOf(pastViews[i].rows),
    myRank: pastViews[i].me?.rank ?? null,
  }));

  return {
    group,
    viewer: { id: viewer.id, role: group.myRole, timezone: viewer.timezone },
    today,
    current,
    upcoming,
    past: pastWithWinners,
    published: lastPublished ? pastWithWinners[0] : null,
    board,
    openedBy,
    average: board ? averagePoints(board.rows) : null,
    categoryNames: categories.map((c) => c.name),
    myWeek,
    feed: { ...feed, joins },
  };
}

// ---------------------------------------------------------------- feed

const feedSelect = {
  id: true,
  startedAt: true,
  durationMinutes: true,
  publicNote: true,
  customCategoryName: true,
  user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } },
  activityCategory: { select: { slug: true, name: true } },
  media: { where: { status: "ready" }, orderBy: [{ position: "asc" }, { uploadedAt: "asc" }], take: 1, select: { url: true, thumbUrl: true } },
} satisfies Prisma.ActivitySelect; // sin `notes` a propósito: la privada no sale de su dueño

/** Cursor opaco "<startedAt ISO>|<id>". */
function encodeCursor(r: { startedAt: Date; id: string }) {
  return `${r.startedAt.toISOString()}|${r.id}`;
}
function decodeCursor(cursor: string | undefined | null): { startedAt: Date; id: string } | null {
  if (!cursor) return null;
  const i = cursor.indexOf("|");
  if (i < 0) return null;
  const startedAt = new Date(cursor.slice(0, i));
  const id = cursor.slice(i + 1);
  return Number.isNaN(startedAt.getTime()) || !id ? null : { startedAt, id };
}

/**
 * Entrenamientos de los miembros vigentes del grupo, del más nuevo al más viejo. Cada uno con los puntos
 * que sumó en la temporada de este grupo donde cayó. El caller ya validó que el viewer es miembro
 * (o lo valida `getGroupForMember` si no se pasa `ctx`).
 */
export async function getGroupFeed(
  groupId: string,
  viewerId: string,
  opts: { cursor?: string | null; limit?: number; now?: Date } = {},
  ctx?: { group: Pick<GroupDTO, "members">; seasons: { id: string; name: string }[] }
): Promise<GroupFeedPage> {
  const limit = Math.min(Math.max(opts.limit ?? FEED_PAGE, 1), 50);
  const group = ctx?.group ?? (await getGroupForMember(groupId, viewerId));
  const seasons = ctx?.seasons ?? (await prisma.season.findMany({ where: { groupId }, select: { id: true, name: true } }));
  const seasonName = new Map(seasons.map((s) => [s.id, s.name]));
  const memberIds = group.members.map((m) => m.userId);
  if (!memberIds.length) return { items: [], nextCursor: null };
  const c = decodeCursor(opts.cursor);
  const rows = await prisma.activity.findMany({
    where: {
      userId: { in: memberIds },
      user: { deletedAt: null }, // una cuenta cerrada puede seguir en el grupo hasta que termine de borrarse
      ...(c ? { OR: [{ startedAt: { lt: c.startedAt } }, { startedAt: c.startedAt, id: { lt: c.id } }] } : {}),
    },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: feedSelect,
  });
  const page = rows.slice(0, limit);
  const ids = page.map((r) => r.id);
  const [points, reactions, weeks] = await Promise.all([
    visibleActivityPoints(viewerId, ids, opts.now),
    getReactionSummaries(ids, viewerId),
    getWeekRewards(viewerId, ids, [...seasonName.keys()], opts.now),
  ]);
  return {
    items: page.map((r) => {
      const scored = (points.get(r.id) ?? []).find((p) => seasonName.has(p.seasonId)) ?? null;
      const week = weeks.get(r.id);
      return {
        id: r.id,
        user: r.user,
        title: categoryLabel(r),
        startedAt: r.startedAt,
        durationMinutes: r.durationMinutes,
        publicNote: r.publicNote,
        points: scored?.points ?? null,
        seasonName: scored ? (seasonName.get(scored.seasonId) ?? null) : null,
        week: week ? { met: week.met, points: week.points, bonus: week.bonus, seasonName: seasonName.get(week.seasonId)! } : null,
        photoUrl: r.media[0]?.url ?? null,
        thumbUrl: r.media[0]?.thumbUrl ?? null,
        reactions: reactions.get(r.id) ?? [],
      };
    }),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
  };
}
