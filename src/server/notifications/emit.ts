/**
 * Emisores (W2-3): arman el contexto con queries, aplican las reglas puras y escriben con `notify`.
 * Sin "server-only": `index.ts` los reexporta y se importa desde scripts con tsx.
 */
import { prisma } from "@/src/lib/db";
import { addDays, addWeeks, dbDateToLocalDate, localDateOf, weekKeyOf, zonedToUtc } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import type { ActivityChange, ActivityEffects } from "@/src/server/activities/effects";
import { getGoalHistory, goalForWeek } from "@/src/server/stats/goal";
import { countByWeek } from "@/src/server/stats/week";
import { weekCountsDaysFrom } from "@/src/server/stats/week-config";
import { SCORE_REASON, weekTarget } from "@/src/server/scoring/compute";
import { AUTO_PUBLISH_DAYS, pendingStep } from "@/src/server/seasons/results-schedule";
import { seasonGates, type PointsVisibility } from "@/src/server/seasons/visibility";
import { aboveOf } from "@/src/server/seasons/visibility-core";
import { getSeasonStandings } from "@/src/server/scoring/queries";
import { notify } from "./notify";
import { planActivityNotifications, pushWindowKey, type GoalWeek, type GroupContext, type RuleContext, type SeasonContext } from "./rules";

/** Membresía vigente de grupo (misma regla que `ACTIVE_MEMBERSHIP` de social). */
const ACTIVE = { leftAt: null, status: "accepted" } as const;
const DAY_MS = 86_400_000;
/** A cuántos puntos se considera que alguien quedó cerca: más o menos un día de entrenamiento. */
export const RIVAL_CLOSE_POINTS = 20;

/** La semana personal del actor, con la misma cuenta que "Tu semana" (`getUserStats`): su zona, su objetivo de esa semana y el corte. */
async function personalWeek(actor: { id: string; timezone: string }, activity: { id: string; startedAt: Date }): Promise<GoalWeek> {
  const weekKey = weekKeyOf(activity.startedAt, actor.timezone);
  const from = zonedToUtc(weekKey, "00:00", actor.timezone);
  const to = zonedToUtc(addWeeks(weekKey, 1), "00:00", actor.timezone);
  const [rows, goals] = await Promise.all([
    prisma.activity.findMany({ where: { userId: actor.id, startedAt: { gte: from, lt: to } }, select: { id: true, startedAt: true } }),
    getGoalHistory(actor.id),
  ]);
  const cut = weekCountsDaysFrom();
  const count = (list: typeof rows) => countByWeek(list.map((r) => localDateOf(r.startedAt, actor.timezone)), cut).get(weekKey) ?? 0;
  return { weekKey, goal: goalForWeek(goals, weekKey), before: count(rows.filter((r) => r.id !== activity.id)), done: count(rows) };
}

type SeasonForGoal = { id: string; groupId: string; startDate: Date; endDate: Date; weeklyGoal: number; minDailyMinutes: number };

/**
 * La semana de la temporada, contada como los puntos: sale de las líneas que acaba de guardar el motor. Un día cuenta con
 * sus actividades que valen y sus minutos mínimos, y una semana cortada pide menos días. `null`: no cuenta en la temporada.
 */
async function seasonWeek(actorId: string, activityId: string, season: SeasonForGoal): Promise<GoalWeek | null> {
  const own = await prisma.scoreEntry.findFirst({ where: { seasonId: season.id, activityId, kind: "workout" }, select: { weekKey: true, detail: true } });
  if (!own?.weekKey) return null;
  const entries = await prisma.scoreEntry.findMany({
    where: { seasonId: season.id, userId: actorId, weekKey: own.weekKey, kind: "workout" },
    select: { reason: true, detail: true },
  });
  type Detail = { day?: string; effectiveMinutes?: number; dayMinutes?: number } | null;
  const days = new Set(entries.flatMap((e) => ((e.reason === null || e.reason === SCORE_REASON.merged) && (e.detail as Detail)?.day ? [(e.detail as Detail)!.day!] : [])));
  const mine = own.detail as Detail;
  // El día ya contaba si sin este entrenamiento también llegaba al mínimo.
  const opened = !!mine?.day && days.has(mine.day) && (mine.dayMinutes ?? 0) - (mine.effectiveMinutes ?? 0) < season.minDailyMinutes;
  const goal = weekTarget({ weeklyGoal: season.weeklyGoal, startDate: dbDateToLocalDate(season.startDate), endDate: dbDateToLocalDate(season.endDate) }, own.weekKey);
  return { weekKey: own.weekKey, goal, before: days.size - (opened ? 1 : 0), done: days.size };
}

async function buildGroupContexts(
  actor: { id: string; timezone: string },
  activity: { id: string; startedAt: Date },
  effects: ActivityEffects,
  now: Date
): Promise<{ groups: GroupContext[]; coMemberIds: Set<string> }> {
  const memberships = await prisma.groupMember.findMany({
    where: { userId: actor.id, ...ACTIVE },
    select: {
      group: { select: { id: true, name: true, timezone: true, members: { where: ACTIVE, select: { userId: true } } } },
    },
  });
  if (!memberships.length) return { groups: [], coMemberIds: new Set() };
  const personal = await personalWeek(actor, activity);
  const seasonIds = effects.scoring.map((e) => e.seasonId);
  const seasons = seasonIds.length
    ? await prisma.season.findMany({ where: { id: { in: seasonIds } }, select: { id: true, groupId: true, startDate: true, endDate: true, weeklyGoal: true, minDailyMinutes: true } })
    : [];
  const seasonOf = new Map(seasons.map((s) => [s.groupId, s]));

  const coMemberIds = new Set<string>();
  const groups: GroupContext[] = [];
  for (const { group } of memberships) {
    const tz = group.timezone;
    const memberIds = group.members.map((m) => m.userId);
    memberIds.forEach((id) => coMemberIds.add(id));
    const weekKey = weekKeyOf(activity.startedAt, tz);
    const from = zonedToUtc(weekKey, "00:00", tz);
    const to = zonedToUtc(addDays(weekKey, 7), "00:00", tz);
    const rows = await prisma.activity.findMany({
      where: { userId: { in: memberIds }, startedAt: { gte: from, lt: to } },
      select: { id: true, userId: true, startedAt: true },
    });
    const day = localDateOf(activity.startedAt, tz);
    const actorRows = rows.filter((r) => r.userId === actor.id);
    const isNewDay = !actorRows.some((r) => r.id !== activity.id && localDateOf(r.startedAt, tz) === day);
    const days = new Set(actorRows.map((r) => localDateOf(r.startedAt, tz))).size;
    const season = seasonOf.get(group.id);
    groups.push({
      groupId: group.id,
      groupName: group.name,
      memberIds,
      weekKey,
      isCurrentWeek: weekKey === weekKeyOf(now, tz),
      isNewDay,
      actorWorkoutsThisWeek: days,
      othersWithWorkoutThisWeek: new Set(rows.filter((r) => r.userId !== actor.id).map((r) => r.userId)).size,
      goalWeek: (season && (await seasonWeek(actor.id, activity.id, season))) ?? personal,
    });
  }
  return { groups, coMemberIds };
}

async function buildSeasonContexts(actorId: string, effects: ActivityEffects, now: Date): Promise<SeasonContext[]> {
  if (!effects.scoring.length) return [];
  const seasons = await prisma.season.findMany({
    where: { id: { in: effects.scoring.map((e) => e.seasonId) } },
    select: {
      id: true,
      name: true,
      groupId: true,
      group: { select: { timezone: true } },
      members: { where: { leftAt: null, disqualifiedAt: null }, select: { userId: true } },
      standings: { where: { state: "active" }, select: { userId: true, points: true, rank: true, currentStreak: true } },
    },
  });
  return seasons.map((s) => ({
    seasonId: s.id,
    seasonName: s.name,
    groupId: s.groupId,
    weekKey: weekKeyOf(now, s.group.timezone),
    memberIds: s.members.map((m) => m.userId),
    actorStreak: s.standings.find((r) => r.userId === actorId)?.currentStreak ?? 0,
    others: s.standings.filter((r) => r.userId !== actorId).map((r) => ({ userId: r.userId, points: r.points, rank: r.rank })),
  }));
}

/**
 * Notificaciones de una actividad. Solo las actividades NUEVAS notifican (editar o borrar no).
 * La llama `runActivityEffects` dentro de un try/catch: nunca rompe el guardado.
 */
export async function emitActivityNotifications(
  change: ActivityChange,
  effects: ActivityEffects,
  opts: { now?: Date } = {}
): Promise<void> {
  if (change.before !== null || !change.after) return;
  const now = opts.now ?? new Date();
  const activity = change.after;
  const actor = await prisma.user.findUnique({ where: { id: change.userId }, select: { id: true, name: true, timezone: true } });
  if (!actor) return;

  const [{ groups, coMemberIds }, seasons, followers, following, category] = await Promise.all([
    buildGroupContexts(actor, activity, effects, now),
    buildSeasonContexts(actor.id, effects, now),
    prisma.follow.findMany({ where: { followingId: actor.id, follower: { isActive: true } }, select: { followerId: true } }),
    prisma.follow.findMany({ where: { followerId: actor.id }, select: { followingId: true } }),
    prisma.activityCategory.findUnique({ where: { id: activity.activityCategoryId }, select: { slug: true, name: true } }),
  ]);
  const followerIds = followers.map((f) => f.followerId);
  const followingSet = new Set(following.map((f) => f.followingId));

  const ctx: RuleContext = {
    actor: { id: actor.id, name: actor.name },
    groups,
    seasons,
    effects,
    isNewActivity: true,
    followerIds,
    friendIdsOutsideGroups: followerIds.filter((id) => followingSet.has(id) && !coMemberIds.has(id)),
    activity: {
      categoryName: category && categoryLabel({ activityCategory: category, customCategoryName: activity.customCategoryName }),
      durationMinutes: activity.durationMinutes,
    },
    windowKey: pushWindowKey(now),
  };

  const gates = await seasonGates(seasons.map((s) => s.seasonId), now);
  const ranks = (seasonId: string | undefined, modes: PointsVisibility[]) => {
    const g = seasonId ? gates.get(seasonId) : undefined;
    return !!g && g.phase === "open" && modes.includes(g.mode);
  };

  for (const p of planActivityNotifications(ctx, activity.id)) {
    let { data, recipientIds } = p;
    if (p.type === "rank_overtaken") {
      if (!ranks(p.seasonId, ["all", "chase"])) continue;
      if (!ranks(p.seasonId, ["all"])) {
        // En `chase` cada uno ve solo a quien tiene justo arriba: a los demás, avisarles les diría un orden que la tabla les tapa.
        const active = await getSeasonStandings(p.seasonId!);
        recipientIds = recipientIds.filter((id) => aboveOf(active, id)?.userId === actor.id);
        // Y nadie sabe el puesto de otro, tampoco por los datos de la notificación.
        if (data) data = Object.fromEntries(Object.entries(data).filter(([k]) => k !== "rankAfter"));
      }
    }
    await notify({
      recipientIds,
      type: p.type,
      actorId: p.actorId,
      groupId: p.groupId,
      seasonId: p.seasonId,
      activityId: p.activityId,
      data,
      dedupeKey: p.dedupe,
    });
  }

  for (const s of seasons) {
    const eff = effects.scoring.find((e) => e.seasonId === s.seasonId);
    if (!eff || !ranks(s.seasonId, ["all"])) continue;
    for (const o of s.others) {
      const gap = o.points - eff.totalAfter;
      // Sigue adelante, quedó cerca y antes no lo estaba.
      if (!s.memberIds.includes(o.userId) || gap < 1 || gap > RIVAL_CLOSE_POINTS || o.points - eff.totalBefore <= RIVAL_CLOSE_POINTS) continue;
      await notify({
        recipientIds: [o.userId],
        type: "rival_close",
        actorId: actor.id,
        groupId: s.groupId,
        seasonId: s.seasonId,
        activityId: activity.id,
        data: { seasonName: s.seasonName, points: gap },
        dedupeKey: (r) => `rival_close:${s.seasonId}:${actor.id}:${r}:${s.weekKey}`,
      });
    }
  }
}

/** Miembros vigentes del grupo de una temporada. */
async function seasonAudience(seasonId: string) {
  return prisma.season.findUnique({
    where: { id: seasonId },
    select: {
      id: true,
      name: true,
      groupId: true,
      startDate: true,
      finalizedAt: true,
      resultsPublishedAt: true,
      group: { select: { name: true, timezone: true, members: { where: ACTIVE, select: { userId: true } } } },
    },
  });
}

/** "Se publicaron los resultados de X" a todo el grupo. Una vez por cierre; no hace nada si no están publicados. */
export async function emitSeasonPublished(seasonId: string): Promise<void> {
  const s = await seasonAudience(seasonId);
  if (!s?.resultsPublishedAt || !s.finalizedAt) return;
  const closedAt = s.finalizedAt;
  // El cron repasa los últimos 7 días. Las que ya salieron con la clave vieja no se repiten.
  const already = await prisma.notification.findMany({
    where: { type: "season_results_published", seasonId: s.id, createdAt: { gte: closedAt } },
    select: { recipientId: true },
  });
  const told = new Set(already.map((n) => n.recipientId));
  await notify({
    recipientIds: s.group.members.map((m) => m.userId).filter((id) => !told.has(id)),
    type: "season_results_published",
    groupId: s.groupId,
    seasonId: s.id,
    data: { seasonName: s.name, groupName: s.group.name },
    // Con el momento del cierre: si se reabre y se publica de nuevo, vuelve a salir.
    dedupeKey: (r) => `season_published:${s.id}:${closedAt.getTime()}:${r}`,
  });
}

/** "Arrancó X en Y" a todo el grupo. Idempotente. */
export async function emitSeasonStarted(seasonId: string): Promise<void> {
  const s = await seasonAudience(seasonId);
  if (!s) return;
  await notify({
    recipientIds: s.group.members.map((m) => m.userId),
    type: "season_started",
    groupId: s.groupId,
    seasonId: s.id,
    data: { seasonName: s.name, groupName: s.group.name },
    dedupeKey: (r) => `season_started:${s.id}:${r}`,
  });
}

/**
 * Para el cron: temporadas que empezaron hoy (o ayer, por si una corrida falló) en la zona de su grupo.
 * Devuelve los ids notificados.
 */
export async function emitDueSeasonStarts(now: Date = new Date()): Promise<string[]> {
  const candidates = await prisma.season.findMany({
    where: { finalizedAt: null, startDate: { gte: new Date(now.getTime() - 3 * DAY_MS), lte: new Date(now.getTime() + DAY_MS) } },
    select: { id: true, startDate: true, group: { select: { timezone: true } } },
  });
  const done: string[] = [];
  for (const s of candidates) {
    const today = localDateOf(now, s.group.timezone);
    const start = dbDateToLocalDate(s.startDate);
    if (start !== today && start !== addDays(today, -1)) continue;
    await emitSeasonStarted(s.id);
    done.push(s.id);
  }
  return done;
}

/**
 * Para el cron: resultados publicados en los últimos 7 días. Cubre la publicación automática
 * (`finalizeDueSeasons`) y la manual (`publishSeasonResultsAction`) sin tocar los archivos de W1-1.
 */
export async function emitRecentlyPublishedSeasons(now: Date = new Date()): Promise<string[]> {
  const seasons = await prisma.season.findMany({
    where: { finalizedAt: { not: null }, resultsPublishedAt: { gte: new Date(now.getTime() - 7 * DAY_MS), lte: now } },
    select: { id: true },
  });
  for (const s of seasons) await emitSeasonPublished(s.id);
  return seasons.map((s) => s.id);
}

/** Al grupo, menos a quien lo hizo. Una por hora y por motivo como mucho: varias ediciones seguidas son un solo cambio. Reabrir avisa siempre. */
export async function emitSeasonRulesChanged(seasonId: string, actorId: string, reason: "rules" | "dates" | "timezone" | "reopened", now: Date = new Date()): Promise<void> {
  const s = await seasonAudience(seasonId);
  if (!s) return;
  const stamp = reason === "reopened" ? now.getTime() : Math.floor(now.getTime() / 3_600_000);
  await notify({
    recipientIds: s.group.members.map((m) => m.userId).filter((id) => id !== actorId),
    type: "season_rules_changed",
    actorId,
    groupId: s.groupId,
    seasonId: s.id,
    data: { seasonName: s.name, groupName: s.group.name, ...(reason === "reopened" ? { kind: reason } : { reason }) },
    dedupeKey: (r) => `season_rules:${s.id}:${reason}:${stamp}:${r}`,
  });
}

/** Un admin cerró antes o adelantó el final. */
export async function emitSeasonClosedEarly(seasonId: string, actorId: string, now: Date = new Date()): Promise<void> {
  const s = await seasonAudience(seasonId);
  if (!s) return;
  await notify({
    recipientIds: s.group.members.map((m) => m.userId).filter((id) => id !== actorId),
    type: "season_closed_early",
    actorId,
    groupId: s.groupId,
    seasonId: s.id,
    data: { seasonName: s.name, groupName: s.group.name },
    dedupeKey: (r) => `season_closed_early:${s.id}:${now.getTime()}:${r}`,
  });
}

/** Para el cron: a los admins, que falta entregar. Dos días antes de publicarse sola, o una vez por semana si ya la abrieron. */
export async function emitPendingResults(now: Date = new Date()): Promise<string[]> {
  const seasons = await prisma.season.findMany({
    where: { finalizedAt: { not: null }, resultsPublishedAt: null },
    select: {
      id: true,
      name: true,
      groupId: true,
      finalizedAt: true,
      resultsPublishedAt: true,
      resultsOpenedAt: true,
      resultsDelivery: true,
      group: { select: { name: true, timezone: true, members: { where: { ...ACTIVE, role: "admin" }, select: { userId: true } } } },
    },
  });
  const done: string[] = [];
  for (const s of seasons) {
    const step = pendingStep(s, now);
    if (step.kind === "none") continue;
    try {
      const closed = s.finalizedAt!.getTime(); // reabrir y volver a cerrar empieza de nuevo
      const due = Math.max(closed + AUTO_PUBLISH_DAYS * DAY_MS, now.getTime() + 2 * DAY_MS - DAY_MS / 2);
      await notify({
        recipientIds: s.group.members.map((m) => m.userId),
        type: "season_results_pending",
        groupId: s.groupId,
        seasonId: s.id,
        data: {
          seasonName: s.name,
          groupName: s.group.name,
          ...(step.kind === "warn" ? { kind: "auto_publish", publishesOn: localDateOf(new Date(due), s.group.timezone) } : { kind: "reminder" }),
        },
        dedupeKey: (r) => `results_pending:${s.id}:${closed}:${step.kind === "warn" ? "warn" : `w${step.week}`}:${r}`,
      });
      done.push(s.id);
    } catch (e) {
      console.error("[cron notifications] results pending", s.id, e); // una temporada rota no frena al resto
    }
  }
  return done;
}
