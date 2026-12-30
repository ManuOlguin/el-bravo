import "server-only";
import type { Outside } from "@/src/components/game/season-copy";
import type { Who } from "@/src/components/ui/who";
import { dueRoutines } from "@/src/features/routines/next";
import { classifySeasons } from "@/src/features/season/classify";
import { startsInLabel, timeLeftLabel } from "@/src/features/season/format";
import { seasonSummarySelect, toSeasonSummary } from "@/src/features/season/summary";
import type { SeasonSummary } from "@/src/features/season/types";
import { prisma } from "@/src/lib/db";
import { personName, toWho } from "@/src/lib/person";
import { addDays, formatLocalDate, localDateOf, weekKeyOfLocalDate, weekKeysBetween, zonedToUtc, type LocalDate } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import { listRoutineCards } from "@/src/server/routines/service";
import { weekTarget } from "@/src/server/scoring/compute";
import { standingsView } from "@/src/server/seasons/visibility";
import { followingIds } from "@/src/server/social/follows";
import { getReactionSummaries } from "@/src/server/social/reactions";
import type { ReactionEmoji, ReactionSummary } from "@/src/server/social/reaction-types";
import { compactPhrase, firstName, maskedPhrase, maskedShortPhrase, outsideOf, rivalsOf, seasonPhrase } from "./logic";
import type { HomeRoutine } from "./routines";

const DAY_MS = 86_400_000;
/** Cuánto se anuncia en Inicio una temporada con resultados nuevos. Antes desaparece si la abrís. */
const PUBLISHED_NOTICE_DAYS = 14;

type SeasonRef = { groupId: string; groupName: string; seasonId: string; seasonName: string };
export type HomeLiveSeason = SeasonRef & {
  timeLeft: string;
  /** Por qué no competís; `null` si competís. */
  outside: Outside | null;
  /** Lo tuyo, como lo pide `SeasonModule`. `null`: no competís. `rank: null`: el modo de la temporada lo tapa. */
  standing: { rank: number | null; points: number } | null;
  rivals: { who: Who; points: number }[];
  /** Con puntos tapados, la de `maskedPhrase`. `null` si no competís. */
  phrase: string | null;
  shortPhrase: string | null;
  /** En "vos y el de arriba", de los demás no se dice ningún total. */
  hideNumbers: boolean;
  /** Días que hacen falta esta semana: menos si la temporada empieza o termina a mitad de semana. */
  weeklyGoal: number;
  /** Con los puntos tapados para todos: quiénes ya entrenaron esta semana, por nombre. */
  trained: { who: Who; weekDays: number }[];
};
export type HomePublishedSeason = SeasonRef & { people: number; weeks: number };
/** Por empezar, con los textos que pide `SeasonModule`. */
export type HomeUpcomingSeason = SeasonRef & { dates: string; startsIn: string; startDate: string; joined: boolean };
export type HomeSeasons = {
  /** Tu grupo más antiguo; `null` si no estás en ninguno. */
  firstGroup: { id: string; name: string; isAdmin: boolean } | null;
  live: HomeLiveSeason[];
  /** Solo la de un grupo que no tiene otra en juego ni sin resultados. */
  upcoming: HomeUpcomingSeason[];
  unpublished: SeasonRef[];
  published: HomePublishedSeason[];
};

async function liveSeason(season: SeasonSummary, ref: SeasonRef, userId: string, today: LocalDate, now: Date): Promise<HomeLiveSeason> {
  const [view, member] = await Promise.all([
    standingsView({ seasonId: season.id, viewerId: userId, now }),
    // El motivo sale de acá y no de la tabla: un descalificado puede no tener fila.
    prisma.seasonMember.findFirst({ where: { seasonId: season.id, userId }, select: { leftAt: true, disqualifiedAt: true } }),
  ]);
  const open = view.mode === "all" || view.revealed;
  const outside = outsideOf(member ?? undefined, view.me?.state === "active");
  // En `chase` solo quien tenés arriba llega con puntos: `rivalsOf` devuelve a esa persona y a nadie más.
  const rivals = outside ? [] : rivalsOf(view.rows, userId);
  const standing = !outside && view.me && view.me.points !== null ? { rank: view.me.rank, points: view.me.points } : null;
  const alone = view.rows.length === 1;
  const goal = weekTarget({ ...season.rules, startDate: season.startDate, endDate: season.endDate }, weekKeyOfLocalDate(today));
  const above = view.above && { name: view.above.row.hasProfile ? firstName(view.above.row.who.name) : view.above.row.who.name, gap: view.above.gap };
  const masked = view.mode !== "all" && !view.revealed && standing ? { mode: view.mode, above, weekDays: view.me!.weekDays, goal, alone } : null;
  return {
    ...ref,
    timeLeft: timeLeftLabel(today, season.endDate),
    outside,
    standing,
    rivals: rivals.map(({ who, points }) => ({ who, points })),
    phrase: masked ? maskedPhrase(masked) : open && standing ? seasonPhrase({ rivals, alone }) : null,
    shortPhrase: masked ? maskedShortPhrase(masked) : open && standing ? compactPhrase(rivals, alone) : null,
    hideNumbers: view.mode === "chase" && !view.revealed,
    weeklyGoal: goal,
    trained: view.mode === "hidden" && !view.revealed ? view.rows.filter((r) => !r.who.you && r.weekDays > 0).slice(0, 7).map(({ who, weekDays }) => ({ who, weekDays })) : [],
  };
}

/**
 * Las temporadas de tus grupos que van en Inicio. De cada grupo, la principal de su página (`classifySeasons`):
 * en juego; si no, terminada sin resultados; si no, la próxima. Aparte, las recién publicadas.
 */
export async function getHomeSeasons(userId: string, opts: { now?: Date } = {}): Promise<HomeSeasons> {
  const now = opts.now ?? new Date();
  const memberships = await prisma.groupMember.findMany({
    where: { userId, leftAt: null, status: "accepted" },
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
    select: {
      role: true,
      group: {
        select: {
          id: true,
          name: true,
          timezone: true,
          seasons: {
            where: { OR: [{ resultsPublishedAt: null }, { resultsPublishedAt: { gte: new Date(now.getTime() - PUBLISHED_NOTICE_DAYS * DAY_MS) } }] },
            orderBy: [{ startDate: "desc" }, { id: "asc" }], // el mismo que el grupo: con dos a la vez, elige la misma
            select: seasonSummarySelect,
          },
        },
      },
    },
  });

  const first = memberships[0];
  const out: HomeSeasons = {
    firstGroup: first ? { id: first.group.id, name: first.group.name, isAdmin: first.role === "admin" } : null,
    live: [],
    upcoming: [],
    unpublished: [],
    published: [],
  };
  const live: Promise<HomeLiveSeason>[] = [];
  for (const { group } of memberships) {
    const today = localDateOf(now, group.timezone);
    const refOf = (s: SeasonSummary): SeasonRef => ({ groupId: group.id, groupName: group.name, seasonId: s.id, seasonName: s.name });
    const { current: season, upcoming, past } = classifySeasons(group.seasons.map((s) => toSeasonSummary(s, userId, group.timezone, now)));

    for (const s of past) if (s.joined) out.published.push({ ...refOf(s), people: s.memberCount, weeks: weekKeysBetween(s.startDate, s.endDate).length });
    if (!season) {
      if (upcoming)
        out.upcoming.push({
          ...refOf(upcoming),
          dates: `${formatLocalDate(upcoming.startDate)} al ${formatLocalDate(upcoming.endDate)}`,
          startsIn: startsInLabel(today, upcoming.startDate),
          startDate: formatLocalDate(upcoming.startDate),
          joined: upcoming.joined,
        });
      continue;
    }
    if (season.status !== "active") {
      out.unpublished.push(refOf(season));
      continue;
    }

    live.push(liveSeason(season, refOf(season), userId, today, now));
  }
  out.live = await Promise.all(live);
  return out;
}

export type WorkoutToday = {
  activityId: string;
  routineId: string | null;
  title: string;
  durationMinutes: number;
  received: { emoji: ReactionEmoji; name: string }[];
};

/** Medianoche a medianoche de hoy en `tz`. */
function todayRange(now: Date, tz: string) {
  const today = localDateOf(now, tz);
  return { gte: zonedToUtc(today, "00:00", tz), lt: zonedToUtc(addDays(today, 1), "00:00", tz) };
}

/** Quién te reaccionó, una vez cada persona, con la primera de sus reacciones en el orden del resumen. */
function receivedBy(summary: ReactionSummary, me: string): WorkoutToday["received"] {
  const seen = new Map<string, { emoji: ReactionEmoji; name: string }>();
  for (const s of summary) for (const u of s.users) if (u.id !== me && !seen.has(u.id)) seen.set(u.id, { emoji: s.emoji, name: firstName(personName(u)) });
  return [...seen.values()];
}

/** Tus rutinas (todas y las tres de Inicio) y lo que entrenaste hoy, lo último primero. */
export async function getHomeRoutines(userId: string, opts: { now?: Date; tz: string }): Promise<{ all: HomeRoutine[]; top: HomeRoutine[]; workoutsToday: WorkoutToday[] }> {
  const now = opts.now ?? new Date();
  const [list, doneToday] = await Promise.all([
    listRoutineCards(userId),
    prisma.activity.findMany({
      where: { userId, startedAt: todayRange(now, opts.tz) },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      select: { id: true, routineId: true, durationMinutes: true, customCategoryName: true, routine: { select: { name: true } }, activityCategory: { select: { slug: true, name: true } } },
    }),
  ]);
  const all = list.map((r): HomeRoutine => ({
    id: r.id,
    name: r.name,
    exerciseCount: r.exerciseCount,
    muscles: r.muscles,
    uses: r.uses,
    lastUsedOn: r.lastUsedAt ? localDateOf(r.lastUsedAt, opts.tz) : null,
    usualMinutes: r.usualMinutes,
    copiedFrom: r.copiedFromUserName ? firstName(r.copiedFromUserName) : null,
  }));
  const reactions = await getReactionSummaries(
    doneToday.map((a) => a.id),
    userId
  );
  const workoutsToday = doneToday.map((a) => ({
    activityId: a.id,
    routineId: a.routineId,
    title: a.routine?.name ?? categoryLabel(a),
    durationMinutes: a.durationMinutes,
    received: receivedBy(reactions.get(a.id) ?? [], userId),
  }));
  return { all, top: dueRoutines(all, localDateOf(now, opts.tz)), workoutsToday };
}

/** Quienes seguís y ya entrenaron hoy (en tu zona), sin repetir, el más reciente primero. */
export async function getFriendsTrainedToday(userId: string, opts: { now?: Date; tz: string; /** A quiénes sigue, si ya se pidió. */ following?: string[] | Promise<string[]> }): Promise<Who[]> {
  const following = await (opts.following ?? followingIds(userId));
  if (following.length === 0) return [];
  const rows = await prisma.activity.findMany({
    where: { userId: { in: following }, user: { isActive: true }, startedAt: todayRange(opts.now ?? new Date(), opts.tz) },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    select: { user: { select: { id: true, name: true, photoUrl: true, deletedAt: true } } },
  });
  return [...new Map(rows.map((r) => [r.user.id, r.user])).values()].map((u) => toWho(u, userId));
}
