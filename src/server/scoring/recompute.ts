/**
 * Recálculo transaccional de temporadas (roadmap D1/D3, contrato §5.5).
 * Toda mutación que afecta puntos (actividades, temporada, membresía, cron) termina acá.
 *
 * Sin `import "server-only"` a propósito: `scripts/migrate-v2-data.ts` importa este módulo desde tsx.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { parseDrops, setVolumeKg } from "@/src/lib/sets";
import { dbDateToLocalDate, localDateOf } from "@/src/lib/time";
import type { ActivityChange } from "@/src/server/activities/effects";
import { freezeDeletedMembers } from "@/src/server/account/delete/freeze";
import { seasonStatus, type SeasonStatus } from "@/src/server/seasons/status";
import { computeSeasonScores, rankTotals } from "./compute";
import { computeAwardWinners, isSeasonAwardType, needsAwardContext, SEASON_AWARD_INFO, type AwardContext } from "./awards";
import type { ScoreLine, ScoringEffect, SeasonRules, SeasonScores, UserTotals, ScoringActivity } from "./types";

export type Tx = Prisma.TransactionClient;
/** Vuelve a mirar el permiso y el estado dentro de la transacción que escribe. Corre primero: bloquea el grupo y después la temporada. */
type Authorize = (tx: Prisma.TransactionClient) => Promise<unknown>;

export const TX_OPTS = { timeout: 15000, maxWait: 10000 } as const;

const statusSelect = { startDate: true, endDate: true, finalizedAt: true, group: { select: { timezone: true } } } as const;
function statusAt(s: { startDate: Date; endDate: Date; finalizedAt: Date | null; group: { timezone: string } }, now: Date): SeasonStatus {
  return seasonStatus(
    { startDate: dbDateToLocalDate(s.startDate), endDate: dbDateToLocalDate(s.endDate), finalizedAt: s.finalizedAt },
    localDateOf(now, s.group.timezone)
  );
}

/** Bloquea la fila de la temporada hasta el fin de la transacción (serializa recálculos y finalización). */
export async function lockSeason(tx: Tx, seasonId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM \`Season\` WHERE id = ${seasonId} FOR UPDATE`;
  return rows.length > 0;
}

/**
 * La membresía de la temporada sigue a la del grupo, mientras no terminó: da de alta a los miembros vigentes que
 * falten, reactiva a los que volvieron (un descalificado no vuelve solo) y deja como foto a quien ya no está. Eso
 * último pasa si se fue con la temporada terminada o cerrada, y después se la reabrió o se le corrió la fecha de fin.
 */
async function syncSeasonMembers(tx: Tx, seasonId: string, now: Date) {
  const s = await tx.season.findUniqueOrThrow({
    where: { id: seasonId },
    select: {
      ...statusSelect,
      group: { select: { timezone: true, members: { select: { userId: true, leftAt: true, status: true, user: { select: { deletedAt: true } } } } } },
      members: { select: { id: true, userId: true, leftAt: true, disqualifiedAt: true } },
    },
  });
  const status = statusAt(s, now);
  if (status === "ended" || status === "finalized") return;
  const enrolled = new Set(s.members.map((m) => m.userId));
  const inGroup = new Set(s.group.members.filter((m) => !m.leftAt && m.status === "accepted").map((m) => m.userId));
  const closed = new Set(s.group.members.filter((m) => m.user.deletedAt).map((m) => m.userId)); // ni entra ni vuelve
  const missing = [...inGroup].filter((id) => !enrolled.has(id) && !closed.has(id));
  const back = s.members.filter((m) => m.leftAt && !m.disqualifiedAt && inGroup.has(m.userId) && !closed.has(m.userId)).map((m) => m.id);
  if (missing.length) await tx.seasonMember.createMany({ data: missing.map((userId) => ({ seasonId, userId })), skipDuplicates: true });
  if (back.length) await tx.seasonMember.updateMany({ where: { id: { in: back } }, data: { leftAt: null } });

  for (const m of s.members.filter((x) => !x.leftAt && !x.disqualifiedAt && !inGroup.has(x.userId))) {
    if (status === "upcoming") {
      await dropFromSeason(tx, seasonId, m.userId);
      continue;
    }
    const leftAt = s.group.members.find((g) => g.userId === m.userId)?.leftAt ?? now;
    await tx.seasonMember.update({ where: { id: m.id }, data: { leftAt } });
    await ensurePhoto(tx, seasonId, m.userId, leftAt);
  }
}

/**
 * Para el cierre: quien borró su cuenta con la temporada sin terminar se fue ese día, aunque la limpieza no haya llegado
 * a sacarlo. Queda como foto y no gana premios. Si la borró con la temporada ya terminada, conserva lo que ganó.
 */
async function leaveClosedAccounts(tx: Tx, seasonId: string): Promise<void> {
  const s = await tx.season.findUniqueOrThrow({
    where: { id: seasonId },
    select: {
      ...statusSelect,
      members: { where: { leftAt: null, user: { deletedAt: { not: null } } }, select: { id: true, userId: true, disqualifiedAt: true, user: { select: { deletedAt: true } } } },
    },
  });
  for (const m of s.members) {
    const leftAt = m.user.deletedAt!;
    const then = statusAt(s, leftAt);
    if (then === "ended") continue;
    if (then === "upcoming" && !m.disqualifiedAt) {
      await dropFromSeason(tx, seasonId, m.userId);
      continue;
    }
    await tx.seasonMember.update({ where: { id: m.id }, data: { leftAt } });
    await ensurePhoto(tx, seasonId, m.userId, leftAt);
  }
}

/** Antes de empezar, salir no deja rastro. */
async function dropFromSeason(tx: Tx, seasonId: string, userId: string) {
  await tx.scoreEntry.deleteMany({ where: { seasonId, userId } });
  await tx.seasonStanding.deleteMany({ where: { seasonId, userId } });
  await tx.seasonMember.deleteMany({ where: { seasonId, userId } });
}

/**
 * Si la persona no tiene fila en la tabla, la reconstruye con sus líneas: lo que había hecho y cargado hasta `until`,
 * con las reglas de hoy. Una fila que ya existe no se toca. El estado y el puesto los pone `settleStandings`.
 */
export async function ensurePhoto(tx: Tx, seasonId: string, userId: string, until: Date): Promise<void> {
  if (await tx.seasonStanding.count({ where: { seasonId, userId } })) return;
  const { rules, season } = await loadRules(tx, seasonId);
  const activities = await tx.activity.findMany({
    where: { userId, startedAt: { ...activityRange(season), lte: until }, createdAt: { lte: until } },
    select: activitySelect,
  });
  const { lines, totals } = computeSeasonScores(rules, [userId], activities, until);
  await tx.scoreEntry.deleteMany({ where: { seasonId, userId, kind: { not: "award" } } });
  await tx.scoreEntry.createMany({ data: lines.map((l) => lineRow(seasonId, l)) });
  await tx.seasonStanding.create({ data: { ...totalsRow(totals[0]), seasonId, userId, rank: 0 } });
}

export const activitySelect = { id: true, userId: true, activityCategoryId: true, startedAt: true, durationMinutes: true } as const;
/** Margen de ±1 día en UTC para cubrir cualquier zona horaria; compute filtra por día local. */
export const activityRange = (s: { startDate: Date; endDate: Date }) => ({ gte: new Date(s.startDate.getTime() - 86_400_000), lt: new Date(s.endDate.getTime() + 2 * 86_400_000) });
const lineRow = (seasonId: string, l: ScoreLine) => ({
  seasonId,
  userId: l.userId,
  activityId: l.activityId,
  kind: l.kind,
  weekKey: l.weekKey,
  points: l.points,
  reason: l.reason,
  detail: l.detail ? (l.detail as Prisma.InputJsonValue) : Prisma.DbNull,
});
const totalsRow = (t: UserTotals) => ({
  points: t.points,
  daysTrained: t.daysTrained,
  activities: t.activities,
  minutes: t.minutes,
  weeksGoalMet: t.weeksGoalMet,
  currentStreak: t.currentStreak,
  bestStreak: t.bestStreak,
});

export async function loadRules(tx: Tx, seasonId: string) {
  const s = await tx.season.findUniqueOrThrow({
    where: { id: seasonId },
    include: {
      group: { select: { timezone: true, name: true } },
      categories: true,
      members: { select: { userId: true, leftAt: true, disqualifiedAt: true } },
      awards: true,
    },
  });
  const rules: SeasonRules = {
    startDate: dbDateToLocalDate(s.startDate),
    endDate: dbDateToLocalDate(s.endDate),
    timezone: s.group.timezone,
    weeklyGoal: s.weeklyGoal,
    minDailyMinutes: s.minDailyMinutes,
    dayBasePoints: s.dayBasePoints,
    timePointsFactor: s.timePointsFactor,
    timeCurveMinutes: s.timeCurveMinutes,
    maxDailyMinutes: s.maxDailyMinutes,
    weeklyGoalBonus: s.weeklyGoalBonus,
    streakBonusStep: s.streakBonusStep,
    streakBonusCap: s.streakBonusCap,
    activeStreakBonusStep: s.activeStreakBonusStep,
    activeStreakBonusCap: s.activeStreakBonusCap,
    categoryWeights: Object.fromEntries(s.categories.map((c) => [c.activityCategoryId, Number(c.weight)])),
  };
  return { season: s, rules };
}

export async function loadSeasonInput(tx: Tx, seasonId: string) {
  const { season: s, rules } = await loadRules(tx, seasonId);
  const isActive = (m: { leftAt: Date | null; disqualifiedAt: Date | null }) => !m.leftAt && !m.disqualifiedAt;
  const memberIds = s.members.filter(isActive).map((m) => m.userId);
  const inactiveIds = s.members.filter((m) => !isActive(m)).map((m) => m.userId);
  const activities: ScoringActivity[] = memberIds.length
    ? await tx.activity.findMany({ where: { userId: { in: memberIds }, startedAt: activityRange(s) }, select: activitySelect })
    : [];
  return { season: s, rules, memberIds, inactiveIds, activities };
}

/** Reescribe a los activos sumando los premios ya otorgados. Las filas de `inactiveIds` son fotos: no se tocan. */
async function writeStandings(tx: Tx, seasonId: string, totals: UserTotals[], inactiveIds: string[]) {
  const awardRows = await tx.scoreEntry.groupBy({ by: ["userId"], where: { seasonId, kind: "award" }, _sum: { points: true } });
  const award = new Map(awardRows.map((r) => [r.userId, r._sum.points ?? 0]));
  const ranked = rankTotals(totals.map((t) => ({ ...t, points: t.points + (award.get(t.userId) ?? 0) })));
  await tx.seasonStanding.deleteMany({ where: { seasonId, userId: { notIn: inactiveIds } } });
  if (ranked.length) {
    await tx.seasonStanding.createMany({
      data: ranked.map((t) => ({ ...totalsRow(t), seasonId, userId: t.userId, state: "active" as const, rank: t.rank })),
    });
  }
  await settleStandings(tx, seasonId);
}

/**
 * Deja la tabla coherente con `SeasonMember` sin recalcular puntos: quien se fue queda en `left` con lo
 * que tenía, un descalificado en `disqualified` con 0, y los activos se renumeran por sus puntos guardados.
 * Los inactivos guardan un puesto posterior al último, que no se muestra (`rank` no admite nulos).
 */
export async function settleStandings(tx: Tx, seasonId: string): Promise<void> {
  const out = await tx.seasonMember.findMany({
    where: { seasonId, OR: [{ leftAt: { not: null } }, { disqualifiedAt: { not: null } }] },
    select: { userId: true, disqualifiedAt: true },
  });
  const left = out.filter((m) => !m.disqualifiedAt).map((m) => m.userId);
  const disqualified = out.filter((m) => m.disqualifiedAt).map((m) => m.userId);
  if (left.length) await tx.seasonStanding.updateMany({ where: { seasonId, userId: { in: left } }, data: { state: "left" } });
  if (disqualified.length) await tx.seasonStanding.updateMany({ where: { seasonId, userId: { in: disqualified } }, data: { state: "disqualified", points: 0 } });

  const active = await tx.seasonStanding.findMany({
    where: { seasonId, state: "active" },
    select: { id: true, userId: true, rank: true, points: true, weeksGoalMet: true, daysTrained: true },
  });
  const before = new Map(active.map((r) => [r.id, r.rank]));
  for (const r of rankTotals(active)) {
    if (before.get(r.id) !== r.rank) await tx.seasonStanding.update({ where: { id: r.id }, data: { rank: r.rank } });
  }
  await tx.seasonStanding.updateMany({ where: { seasonId, state: { not: "active" } }, data: { rank: active.length + 1 } });
}

/** Recalcula dentro de una transacción que ya tiene la fila bloqueada. No mira `finalizedAt`. */
export async function recomputeWithin(tx: Tx, seasonId: string, now: Date) {
  await syncSeasonMembers(tx, seasonId, now);
  const input = await loadSeasonInput(tx, seasonId);
  const scores = computeSeasonScores(input.rules, input.memberIds, input.activities, now);
  await tx.scoreEntry.deleteMany({ where: { seasonId, kind: { not: "award" }, userId: { notIn: input.inactiveIds } } });
  if (scores.lines.length) {
    await tx.scoreEntry.createMany({ data: scores.lines.map((l) => lineRow(seasonId, l)) });
  }
  await writeStandings(tx, seasonId, scores.totals, input.inactiveIds);
  await tx.season.update({ where: { id: seasonId }, data: { lastComputedAt: now } });
  return { ...input, scores };
}

/**
 * Recalcula la temporada completa. Si está finalizada no hace nada (resultados congelados),
 * salvo con `force` (reabrir, solo admin).
 */
export async function recomputeSeason(seasonId: string, opts: { force?: boolean; now?: Date } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  await prisma.$transaction(async (tx) => {
    if (!(await lockSeason(tx, seasonId))) return;
    const s = await tx.season.findUniqueOrThrow({ where: { id: seasonId }, select: { finalizedAt: true } });
    if (s.finalizedAt && !opts.force) return;
    await recomputeWithin(tx, seasonId, now);
  }, TX_OPTS);
}

/**
 * Recalcula las temporadas afectadas por un cambio de actividad: donde la persona compite, más las que están en
 * juego en sus grupos (si todavía no tenía fila, entra con este recálculo), y cuyo rango cubre la fecha local (zona del grupo) de `before` o `after`.
 * Las temporadas finalizadas se saltean. Devuelve un efecto por temporada recalculada.
 */
export async function recomputeSeasonsForChange(change: ActivityChange, opts: { now?: Date } = {}): Promise<ScoringEffect[]> {
  const snaps = [change.before, change.after].filter((x): x is NonNullable<typeof x> => !!x);
  if (!snaps.length) return [];
  // Prefiltro en UTC con margen holgado; el filtro exacto por fecha local (zona del grupo) va abajo.
  const times = snaps.map((a) => a.startedAt.getTime());
  const maxDay = new Date(Math.max(...times) + 86_400_000);
  const minDay = new Date(Math.min(...times) - 2 * 86_400_000);

  const now = opts.now ?? new Date();
  const enrolled = { userId: change.userId, leftAt: null, disqualifiedAt: null };
  const candidates = await prisma.season.findMany({
    where: {
      finalizedAt: null,
      startDate: { lte: maxDay },
      endDate: { gte: minDay },
      members: { none: { userId: change.userId, disqualifiedAt: { not: null } } },
      OR: [{ members: { some: enrolled } }, { group: { members: { some: { userId: change.userId, leftAt: null, status: "accepted" } } } }],
    },
    select: {
      id: true, name: true, groupId: true, startDate: true, endDate: true, finalizedAt: true,
      group: { select: { name: true, timezone: true } },
      members: { where: enrolled, select: { id: true } },
    },
  });

  const seasons = candidates
    .filter((s) => s.members.length > 0 || statusAt(s, now) === "active")
    .filter((s) => {
      const start = dbDateToLocalDate(s.startDate);
      const end = dbDateToLocalDate(s.endDate);
      return snaps.some((a) => {
        const d = localDateOf(a.startedAt, s.group.timezone);
        return d >= start && d <= end;
      });
    })
    .sort((a, b) => a.id.localeCompare(b.id)); // orden fijo de locks entre recálculos concurrentes

  const activityId = (change.after ?? change.before)!.id;
  const effects: ScoringEffect[] = [];
  for (const s of seasons) {
    const before = await prisma.seasonStanding.findUnique({
      where: { seasonId_userId: { seasonId: s.id, userId: change.userId } },
      select: { points: true, rank: true, state: true },
    });
    await recomputeSeason(s.id, { now });
    const [after, entry] = await Promise.all([
      prisma.seasonStanding.findUnique({
        where: { seasonId_userId: { seasonId: s.id, userId: change.userId } },
        select: { points: true, rank: true, state: true },
      }),
      change.after
        ? prisma.scoreEntry.findFirst({ where: { seasonId: s.id, activityId, kind: "workout" }, select: { points: true, reason: true } })
        : null,
    ]);
    if (after?.state !== "active") continue; // ya no está en el grupo: quedó como foto
    effects.push({
      seasonId: s.id,
      seasonName: s.name,
      groupId: s.groupId,
      groupName: s.group.name,
      activityPoints: entry?.points ?? 0,
      activityReason: entry?.reason ?? null,
      totalBefore: before?.points ?? 0,
      totalAfter: after.points,
      rankBefore: before?.state === "active" ? before.rank : null,
      rankAfter: after.rank,
    });
  }
  return effects;
}

/**
 * Finaliza la temporada: recalcula, otorga premios y congela resultados. Idempotente y seguro en paralelo
 * (lock de fila + chequeo de `finalizedAt` dentro de la transacción).
 */
export async function finalizeSeason(seasonId: string, opts: { publish: boolean; now?: Date; authorize?: Authorize }): Promise<boolean> {
  const now = opts.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await opts.authorize?.(tx);
    if (!(await lockSeason(tx, seasonId))) return false;
    const current = await tx.season.findUniqueOrThrow({ where: { id: seasonId }, select: { finalizedAt: true } });
    if (current.finalizedAt) return false;

    // Estado limpio de premios (por si quedó algo de una reapertura a medias).
    await tx.scoreEntry.deleteMany({ where: { seasonId, kind: "award" } });
    await tx.seasonAwardWinner.deleteMany({ where: { seasonAward: { seasonId } } });

    await leaveClosedAccounts(tx, seasonId);
    const { season, rules, inactiveIds, activities, scores } = await recomputeWithin(tx, seasonId, now);
    await grantAwards(tx, seasonId, season.awards, scores, activities, rules);
    await writeStandings(tx, seasonId, scores.totals, inactiveIds);
    await tx.season.update({
      where: { id: seasonId },
      data: { finalizedAt: now, ...(opts.publish ? { resultsPublishedAt: now } : {}) },
    });
    return true;
  }, TX_OPTS);
}

/**
 * Datos de los premios divertidos: categoría, series por grupo muscular (repartidas por el % de cada
 * músculo del ejercicio), kilos (peso × reps, con las bajadas de los dropsets), fotos y reacciones entre miembros (sin contar las propias).
 */
export async function loadAwardContext(tx: Tx, activities: ScoringActivity[], members: Set<string>): Promise<AwardContext> {
  const ids = activities.map((a) => a.id);
  const ctx: AwardContext = { activities: new Map(), reactionsReceived: new Map(), reactionsGiven: new Map() };
  if (ids.length === 0) return ctx;
  const [categories, sets, media, reactions] = await Promise.all([
    tx.activityCategory.findMany({ where: { id: { in: [...new Set(activities.map((a) => a.activityCategoryId))] } }, select: { id: true, slug: true } }),
    tx.activitySet.findMany({
      where: { completed: true, activityExercise: { activityId: { in: ids } } },
      select: {
        weightKg: true,
        reps: true,
        drops: true,
        activityExercise: { select: { activityId: true, exercise: { select: { muscles: { select: { percentage: true, muscle: { select: { groupKey: true } } } } } } } },
      },
    }),
    tx.activityMedia.groupBy({ by: ["activityId"], where: { activityId: { in: ids }, status: "ready" }, _count: { _all: true } }),
    tx.reaction.findMany({ where: { activityId: { in: ids } }, select: { userId: true, activity: { select: { userId: true } } } }),
  ]);
  const slug = new Map(categories.map((c) => [c.id, c.slug]));
  for (const a of activities) ctx.activities.set(a.id, { categorySlug: slug.get(a.activityCategoryId) ?? null, setsByGroup: {}, volumeKg: 0, photos: 0 });
  for (const s of sets) {
    const e = ctx.activities.get(s.activityExercise.activityId);
    if (!e) continue;
    e.volumeKg += setVolumeKg({ ...s, drops: parseDrops(s.drops) });
    const muscles = s.activityExercise.exercise.muscles.filter((m) => m.percentage > 0);
    const total = muscles.reduce((acc, m) => acc + m.percentage, 0);
    for (const m of muscles) e.setsByGroup[m.muscle.groupKey] = (e.setsByGroup[m.muscle.groupKey] ?? 0) + m.percentage / total;
  }
  for (const m of media) {
    const e = ctx.activities.get(m.activityId);
    if (e) e.photos = m._count._all;
  }
  for (const r of reactions) {
    const owner = r.activity.userId;
    if (r.userId === owner) continue;
    if (members.has(owner)) ctx.reactionsReceived.set(owner, (ctx.reactionsReceived.get(owner) ?? 0) + 1);
    if (members.has(r.userId)) ctx.reactionsGiven.set(r.userId, (ctx.reactionsGiven.get(r.userId) ?? 0) + 1);
  }
  return ctx;
}

/** Lo que suma un premio. Los de la vergüenza, nada, aunque el admin les cargue puntos. */
export const awardPoints = (a: { awardType: string; bonusPoints: number }) =>
  isSeasonAwardType(a.awardType) && !SEASON_AWARD_INFO[a.awardType].shame ? a.bonusPoints : 0;
export const awardRow = (seasonId: string, a: { awardType: string }, w: { userId: string; value: number }, points: number) => ({
  seasonId,
  userId: w.userId,
  kind: "award" as const,
  points,
  reason: `Premio: ${a.awardType}`,
  detail: { awardType: a.awardType, value: w.value } as Prisma.InputJsonValue,
});

async function grantAwards(
  tx: Tx,
  seasonId: string,
  awards: { id: string; awardType: string; bonusPoints: number }[],
  scores: SeasonScores,
  activities: ScoringActivity[],
  rules: SeasonRules
) {
  const ctx = awards.some((a) => isSeasonAwardType(a.awardType) && needsAwardContext(a.awardType))
    ? await loadAwardContext(tx, activities, new Set(scores.totals.map((t) => t.userId)))
    : undefined;
  for (const award of awards) {
    if (!isSeasonAwardType(award.awardType)) continue;
    const winners = computeAwardWinners(award.awardType, scores, activities, rules, ctx);
    if (!winners.length) continue;
    await tx.seasonAwardWinner.createMany({
      data: winners.map((w) => ({ seasonAwardId: award.id, userId: w.userId, value: w.value })),
    });
    if (awardPoints(award) > 0) {
      await tx.scoreEntry.createMany({ data: winners.map((w) => awardRow(seasonId, award, w, awardPoints(award))) });
    }
  }
}

/** Publica los resultados de una temporada cerrada con `resultsReveal: manual`. Idempotente; una reabierta no se publica. */
export async function publishSeasonResults(seasonId: string, opts: { now?: Date; db?: Tx } = {}): Promise<void> {
  await (opts.db ?? prisma).season.updateMany({
    where: { id: seasonId, finalizedAt: { not: null }, resultsPublishedAt: null },
    data: { resultsPublishedAt: opts.now ?? new Date() },
  });
}

/**
 * Reabre una temporada finalizada (solo admin, lo valida la acción): borra premios otorgados,
 * `finalizedAt`, la publicación, la apertura y la entrega, y recalcula.
 */
export async function reopenSeason(seasonId: string, opts: { now?: Date; authorize?: Authorize } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  await prisma.$transaction(async (tx) => {
    await opts.authorize?.(tx);
    if (!(await lockSeason(tx, seasonId))) return;
    // Los premios de este cierre ya no valen: se restan de la fila, por si es de alguien que se fue y queda como foto.
    const awards = await tx.scoreEntry.groupBy({ by: ["userId"], where: { seasonId, kind: "award" }, _sum: { points: true } });
    for (const a of awards) {
      await tx.seasonStanding.updateMany({ where: { seasonId, userId: a.userId, state: "active" }, data: { points: { decrement: a._sum.points ?? 0 } } });
    }
    await tx.scoreEntry.deleteMany({ where: { seasonId, kind: "award" } });
    await tx.seasonAwardWinner.deleteMany({ where: { seasonAward: { seasonId } } });
    // Todo junto: si el cierre se deshace, también quién lo abrió y cómo se entregó. Queda en `manual` aunque fuera
    // de las que se publicaban solas: si no, se publicaría otra vez en el acto.
    await tx.season.update({
      where: { id: seasonId },
      data: {
        finalizedAt: null, resultsPublishedAt: null, resultsReveal: "manual",
        resultsOpenedAt: null, resultsOpenedById: null, resultsDelivery: null, resultsPdfNonce: null,
      },
    });
    await freezeDeletedMembers(tx, seasonId); // después de restar los premios y antes del recálculo
    await recomputeWithin(tx, seasonId, now);
  }, TX_OPTS);
}

/** Bloquea, por id, las temporadas sin cerrar del grupo. Va justo después de `lockGroup`. */
export async function lockOpenSeasons(tx: Tx, groupId: string): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM \`Season\` WHERE groupId = ${groupId} AND finalizedAt IS NULL ORDER BY id FOR UPDATE`;
  return rows.map((r) => r.id);
}

/** Saca a la persona de las que no terminaron: antes de empezar, sin rastro; en curso, como foto. Con `disqualifiedById`, por trampa: dice si anuló puntos en alguna. */
export async function removeFromSeasons(
  tx: Tx,
  seasonIds: string[],
  userId: string,
  opts: { now: Date; disqualifiedById?: string }
): Promise<{ annulled: boolean }> {
  const { now, disqualifiedById } = opts;
  let annulled = false;
  for (const seasonId of seasonIds) {
    const key = { seasonId_userId: { seasonId, userId } };
    const status = statusAt(await tx.season.findUniqueOrThrow({ where: { id: seasonId }, select: statusSelect }), now);
    if (status === "upcoming") {
      const m = await tx.seasonMember.findUnique({ where: key, select: { disqualifiedAt: true } });
      if (m?.disqualifiedAt) continue;
      await dropFromSeason(tx, seasonId, userId);
      await settleStandings(tx, seasonId);
      continue;
    }
    if (status !== "active") continue; // ya terminó: el resultado no se mueve
    await recomputeWithin(tx, seasonId, now); // último cálculo con la persona adentro
    const m = await tx.seasonMember.findUnique({ where: key, select: { leftAt: true, disqualifiedAt: true } });
    if (!m) continue;
    const annul = !!disqualifiedById && !m.disqualifiedAt;
    annulled ||= annul;
    await tx.seasonMember.update({
      where: key,
      data: {
        leftAt: m.leftAt ?? now,
        ...(annul ? { disqualifiedAt: now, disqualifiedById } : {}),
      },
    });
    await settleStandings(tx, seasonId);
  }
  return { annulled };
}

/** Recalcula (y da de alta en) las temporadas del grupo que no terminaron. Fuera de una transacción. */
export async function recomputeOpenSeasons(groupId: string, now: Date = new Date()): Promise<void> {
  const seasons = await prisma.season.findMany({ where: { groupId, finalizedAt: null }, select: { id: true, ...statusSelect }, orderBy: { id: "asc" } });
  for (const s of seasons) {
    const status = statusAt(s, now);
    if (status === "upcoming" || status === "active") await recomputeSeason(s.id, { now });
  }
}
