/**
 * Descalificar (y revertir) con la temporada cerrada. No recalcula a los demás: usa los puntos guardados,
 * porque releer entrenamientos editados después del cierre movería a terceros.
 */
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { dbDateToLocalDate, localDateOf } from "@/src/lib/time";
import { seasonStatus } from "@/src/server/seasons/status";
import { computeAwardWinners, isSeasonAwardType, needsAwardContext, SEASON_AWARD_INFO, type SeasonAwardType } from "./awards";
import { computeSeasonScores } from "./compute";
import {
  activityRange,
  activitySelect,
  awardPoints,
  awardRow,
  ensurePhoto,
  loadAwardContext,
  loadRules,
  lockSeason,
  recomputeWithin,
  settleStandings,
  TX_OPTS,
  type Tx,
} from "./recompute";
import type { SeasonRules } from "./types";
import type { StandingState } from "./queries";

export class DisqualifyError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
    this.name = "DisqualifyError";
  }
}

export type ResultRow = { userId: string; name: string | null; state: StandingState; rank: number | null; points: number };
/** Un premio que cambió de manos. Sin `winners`, quedó sin ganador. */
export type AwardChange = { name: string; winners: { userId: string; name: string | null }[] };
export type ResultChange = { before: ResultRow[]; after: ResultRow[]; awards: AwardChange[] };

/** Se lanza para deshacer la transacción de una vista previa, con el resultado adentro. */
class DryRun extends Error {
  constructor(public result: ResultChange) {
    super("dry-run");
  }
}

async function run(dryRun: boolean | undefined, fn: (tx: Tx) => Promise<ResultChange>): Promise<ResultChange> {
  try {
    return await prisma.$transaction(async (tx) => {
      const result = await fn(tx);
      if (dryRun) throw new DryRun(result);
      return result;
    }, TX_OPTS);
  } catch (e) {
    if (e instanceof DryRun) return e.result;
    throw e;
  }
}

/** Una cuenta eliminada no guarda nombre: sin esto, la vista previa diría "Usuario". */
const nameOf = (userId: string, u: { name: string | null; deletedAt: Date | null }) => (u.deletedAt ? personName({ id: userId, ...u }) : u.name);

async function snapshot(tx: Tx, seasonId: string): Promise<ResultRow[]> {
  const rows = await tx.seasonStanding.findMany({
    where: { seasonId },
    orderBy: [{ state: "asc" }, { rank: "asc" }, { userId: "asc" }],
    select: { userId: true, state: true, rank: true, points: true, user: { select: { name: true, deletedAt: true } } },
  });
  return rows.map((r) => ({ userId: r.userId, name: nameOf(r.userId, r.user), state: r.state, rank: r.state === "active" ? r.rank : null, points: r.points }));
}

async function load(tx: Tx, seasonId: string, userId: string, now: Date) {
  if (!(await lockSeason(tx, seasonId))) throw new DisqualifyError("No encontramos la temporada.");
  const s = await tx.season.findUniqueOrThrow({
    where: { id: seasonId },
    select: {
      startDate: true, endDate: true, finalizedAt: true,
      group: { select: { timezone: true } },
      members: { where: { userId }, select: { id: true, leftAt: true, disqualifiedAt: true } },
    },
  });
  const status = seasonStatus(
    { startDate: dbDateToLocalDate(s.startDate), endDate: dbDateToLocalDate(s.endDate), finalizedAt: s.finalizedAt },
    localDateOf(now, s.group.timezone)
  );
  const member = s.members[0];
  if (!member) throw new DisqualifyError("Esa persona no jugó esta temporada.");
  return { status, member, finalizedAt: s.finalizedAt };
}

type Award = { id: string; awardType: SeasonAwardType; bonusPoints: number };
type Winner = { userId: string; value: number };
type Totals = { userId: string; daysTrained: number; minutes: number; bestStreak: number; weeksGoalMet: number };

/**
 * Premios que salen de números guardados en la tabla: valen lo que valían al cerrar. Los demás dependen de
 * entrenamientos que pudieron cambiar después, así que no se reparten de nuevo.
 */
const FROM_TABLE = new Set<SeasonAwardType>(["most_days", "most_minutes", "best_streak", "perfect_attendance", "ghost"]);

async function loadAwards(tx: Tx, seasonId: string) {
  const rows = await tx.seasonAward.findMany({
    where: { seasonId },
    orderBy: { id: "asc" },
    select: { id: true, awardType: true, bonusPoints: true, winners: { orderBy: { userId: "asc" }, select: { userId: true, value: true, user: { select: { name: true, deletedAt: true } } } } },
  });
  return rows.flatMap((a) => (isSeasonAwardType(a.awardType) ? [{ ...a, awardType: a.awardType }] : []));
}

/** Los premios que cambiaron de manos, con quienes los tienen ahora. */
async function awardChanges(tx: Tx, seasonId: string, before: Awaited<ReturnType<typeof loadAwards>>): Promise<AwardChange[]> {
  const ids = (a: { winners: Winner[] }) => a.winners.map((w) => w.userId).join();
  const old = new Map(before.map((a) => [a.id, ids(a)]));
  return (await loadAwards(tx, seasonId))
    .filter((a) => old.get(a.id) !== ids(a))
    .map((a) => ({ name: SEASON_AWARD_INFO[a.awardType].name, winners: a.winners.map((w) => ({ userId: w.userId, name: nameOf(w.userId, w.user) })) }));
}

async function giveAward(tx: Tx, seasonId: string, award: Award, w: Winner) {
  await tx.seasonAwardWinner.create({ data: { seasonAwardId: award.id, userId: w.userId, value: w.value } });
  const points = awardPoints(award);
  if (!points) return;
  await tx.scoreEntry.create({ data: awardRow(seasonId, award, w, points) });
  await tx.seasonStanding.updateMany({ where: { seasonId, userId: w.userId }, data: { points: { increment: points } } });
}

/**
 * Le saca el premio. Con `remember` queda anotado con qué valor lo tenía, como el resto de sus líneas: un
 * descalificado no suma ni muestra ninguna, y al devolverle los puntos se decide con ese valor.
 */
async function takeAward(tx: Tx, seasonId: string, award: Award, w: Winner, opts: { remember: boolean }) {
  await tx.seasonAwardWinner.deleteMany({ where: { seasonAwardId: award.id, userId: w.userId } });
  const where = { seasonId, userId: w.userId, kind: "award" as const, reason: awardRow(seasonId, award, w, 0).reason };
  const { _sum } = await tx.scoreEntry.aggregate({ where, _sum: { points: true } });
  await tx.scoreEntry.deleteMany({ where });
  if (opts.remember) await tx.scoreEntry.create({ data: awardRow(seasonId, award, w, 0) });
  await tx.seasonStanding.updateMany({ where: { seasonId, userId: w.userId }, data: { points: { decrement: _sum.points ?? 0 } } });
}

const competing = (tx: Tx, seasonId: string) =>
  tx.seasonStanding.findMany({ where: { seasonId, state: "active" }, select: { userId: true, daysTrained: true, minutes: true, bestStreak: true, weeksGoalMet: true } });

function winnersFromTable(type: SeasonAwardType, rows: Totals[], rules: SeasonRules): Winner[] {
  const totals = rows.map((r) => ({ ...r, points: 0, activities: 0, currentStreak: 0, longestActivityMinutes: 0, categories: 0, weeks: [] }));
  return computeAwardWinners(type, { totals, ranked: [], lines: [] }, [], rules);
}

/**
 * Con qué valor compite por un premio quien vuelve. `null`: no compite. Primero lo anotado al anularle; si no,
 * su fila. Si la descalificaron antes del cierre no hay nada anotado, y se miran sus propios entrenamientos
 * cargados hasta entonces; los de fotos y reacciones no: no se sabe cuáles había.
 */
async function valueFor(tx: Tx, seasonId: string, type: SeasonAwardType, p: { row: Totals; remembered: Map<string, number>; rules: SeasonRules; finalizedAt: Date; outAtClose: boolean }): Promise<number | null> {
  const { row, rules, finalizedAt } = p;
  const noted = p.remembered.get(type);
  if (noted !== undefined) return noted;
  if (type === "ghost") return row.daysTrained;
  if (FROM_TABLE.has(type)) return winnersFromTable(type, [row], rules)[0]?.value ?? null;
  if (!p.outAtClose || SEASON_AWARD_INFO[type].group === "social") return null;
  const season = await tx.season.findUniqueOrThrow({ where: { id: seasonId }, select: { startDate: true, endDate: true } });
  const activities = await tx.activity.findMany({ where: { userId: row.userId, startedAt: activityRange(season), createdAt: { lte: finalizedAt } }, select: activitySelect });
  const scores = computeSeasonScores(rules, [row.userId], activities, finalizedAt);
  const ctx = needsAwardContext(type) ? await loadAwardContext(tx, activities, new Set([row.userId])) : undefined;
  return computeAwardWinners(type, scores, activities, rules, ctx)[0]?.value ?? null;
}

type Params = {
  seasonId: string;
  userId: string;
  now?: Date;
  dryRun?: boolean;
  /** Corre primero, dentro de la transacción: bloquea y vuelve a mirar el permiso. */
  authorize?: (tx: Tx) => Promise<void>;
};

export function disqualifyInClosedSeason(p: Params & { byId: string }): Promise<ResultChange> {
  const { seasonId, userId, byId } = p;
  const now = p.now ?? new Date();
  return run(p.dryRun, async (tx) => {
    await p.authorize?.(tx);
    const { status, member, finalizedAt } = await load(tx, seasonId, userId, now);
    // En juego, a quien está en el grupo se lo anula al expulsarlo. A quien ya se fue, acá.
    if (status === "upcoming" || (status === "active" && !member.leftAt)) {
      throw new DisqualifyError("La temporada sigue en juego. Para anular sus puntos, expulsá a la persona del grupo.");
    }
    if (member.disqualifiedAt) throw new DisqualifyError("Esa persona ya está descalificada.");
    const before = await snapshot(tx, seasonId);
    const awards = await loadAwards(tx, seasonId);
    await ensurePhoto(tx, seasonId, userId, member.leftAt ?? finalizedAt ?? now);

    const orphan: Award[] = [];
    for (const a of awards) {
      const mine = a.winners.find((w) => w.userId === userId);
      if (!mine) continue;
      await takeAward(tx, seasonId, a, mine, { remember: true });
      if (a.winners.length === 1 && FROM_TABLE.has(a.awardType)) orphan.push(a);
    }
    // Sin los premios, para devolvérselos tal cual aunque después borre entrenamientos (y con ellos, sus líneas).
    const { points } = await tx.seasonStanding.findUniqueOrThrow({ where: { seasonId_userId: { seasonId, userId } }, select: { points: true } });
    await tx.scoreEntry.create({ data: { seasonId, userId, kind: "award", points: 0, reason: "Puntos al anular", detail: { points } } });
    await tx.seasonMember.update({ where: { id: member.id }, data: { disqualifiedAt: now, disqualifiedById: byId } });
    await settleStandings(tx, seasonId); // la persona sale de la tabla antes de repartir de nuevo
    if (orphan.length) {
      const { rules } = await loadRules(tx, seasonId);
      const rows = await competing(tx, seasonId);
      for (const a of orphan) for (const w of winnersFromTable(a.awardType, rows, rules)) await giveAward(tx, seasonId, a, w);
      await settleStandings(tx, seasonId);
    }
    return { before, after: await snapshot(tx, seasonId), awards: await awardChanges(tx, seasonId, awards) };
  });
}

export function undoDisqualification(p: Params): Promise<ResultChange> {
  const { seasonId, userId } = p;
  const now = p.now ?? new Date();
  return run(p.dryRun, async (tx) => {
    await p.authorize?.(tx);
    const { status, member, finalizedAt } = await load(tx, seasonId, userId, now);
    if (!member.disqualifiedAt) throw new DisqualifyError("Esa persona no está descalificada.");
    const before = await snapshot(tx, seasonId);
    const awards = await loadAwards(tx, seasonId);
    await ensurePhoto(tx, seasonId, userId, member.leftAt ?? finalizedAt ?? now);
    await tx.seasonMember.update({ where: { id: member.id }, data: { disqualifiedAt: null, disqualifiedById: null, disqualifiedReason: null } });
    const noted = await tx.scoreEntry.findMany({ where: { seasonId, userId, kind: "award" }, select: { detail: true } });
    await tx.scoreEntry.deleteMany({ where: { seasonId, userId, kind: "award" } });
    const notes = noted.map((n) => (n.detail ?? {}) as { awardType?: unknown; value?: unknown; points?: unknown });
    const kept = notes.find((d) => typeof d.points === "number")?.points as number | undefined;
    const { _sum } = await tx.scoreEntry.aggregate({ where: { seasonId, userId }, _sum: { points: true } });
    const state = member.leftAt ? ("left" as const) : ("active" as const);
    await tx.seasonStanding.updateMany({ where: { seasonId, userId }, data: { state, points: kept ?? _sum.points ?? 0 } });

    if (status === "upcoming" || status === "active") {
      await recomputeWithin(tx, seasonId, now); // si está en el grupo, vuelve a competir con todo
    } else {
      if (finalizedAt && state === "active") {
        const { rules } = await loadRules(tx, seasonId);
        const rows = await competing(tx, seasonId);
        const row = rows.find((r) => r.userId === userId)!;
        const remembered = new Map(
          notes.flatMap((d) => (typeof d.awardType === "string" && typeof d.value === "number" ? [[d.awardType, d.value] as const] : []))
        );
        const outAtClose = member.disqualifiedAt < finalizedAt;
        for (const a of awards) {
          const value = await valueFor(tx, seasonId, a.awardType, { row, remembered, rules, finalizedAt, outAtClose });
          if (value === null) continue;
          if (!a.winners.length && a.awardType === "ghost" && !remembered.has("ghost")) {
            for (const w of winnersFromTable("ghost", rows, rules)) await giveAward(tx, seasonId, a, w); // recién ahora no empatan todos
            continue;
          }
          // Contra el valor guardado de quienes lo tienen, no contra sus entrenamientos de hoy.
          const diff = a.winners.length ? (value - a.winners[0].value) * (a.awardType === "ghost" ? -1 : 1) : 1;
          if (diff < 0) continue;
          if (diff > 0) for (const w of a.winners) await takeAward(tx, seasonId, a, w, { remember: false });
          await giveAward(tx, seasonId, a, { userId, value });
        }
      }
      await settleStandings(tx, seasonId);
    }
    return { before, after: await snapshot(tx, seasonId), awards: await awardChanges(tx, seasonId, awards) };
  });
}
