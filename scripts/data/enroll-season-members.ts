/**
 * Entrar al grupo pasa a ser entrar a la temporada: suma a cada temporada sin terminar a los miembros
 * vigentes del grupo que no estaban, y devuelve a quienes habían salido solo de la temporada.
 * No toca las cerradas ni las terminadas sin publicar: el admin quizás ya vio ese resultado.
 *
 * También guarda la foto de quienes ya no están en el grupo ("Se fue"). Es una reconstrucción: usa los
 * entrenamientos y las reglas de hoy, cortados en la fecha de salida. Puede no coincidir con lo que tenía ese día.
 *
 * Antes del deploy solo se simula. `--apply` va DESPUÉS: el código viejo borra la tabla entera en cada
 * recálculo, y hasta que la borre mostraría a quien se fue como si compitiera.
 *
 * La simulación imprime una huella de lo que escribiría. `--apply --expect <huella>` no escribe si el plan cambió, y en
 * una base que no es local es obligatoria: lo que se escribe es lo que se aprobó.
 *
 * `--snapshot` va ANTES del deploy: desde ahí el alta es automática y ningún archivo de `--apply` la registra.
 *
 *   npx tsx scripts/data/enroll-season-members.ts [--snapshot | --apply [--expect <huella>] | --revert <archivo> | --revert --from-snapshot <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { dbDateToLocalDate, localDateOf } from "@/src/lib/time";
import { computeAwardWinners, isSeasonAwardType, needsAwardContext, SEASON_AWARD_INFO } from "@/src/server/scoring/awards";
import { computeSeasonScores } from "@/src/server/scoring/compute";
import type { ScoreLine, SeasonRules, UserTotals } from "@/src/server/scoring/types";
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

type Person = { userId: string; name: string | null };
type TableRow = Person & { rank: number; points: number };
type StoredTotals = Pick<UserTotals, "points" | "daysTrained" | "activities" | "minutes" | "weeksGoalMet" | "currentStreak" | "bestStreak">;
/** `leftOn`: el día en que se fue o la descalificaron, en la hora del grupo. Con `disqualifiedAt`, su fila es "Descalificado". */
export type Snapshot = Person & { id: string; leftAt: string | null; disqualifiedAt: string | null; leftOn: string; rank: number; totals: StoredTotals; lines: ScoreLine[] };
/** `today` y `after`: quién lo ganaría si la temporada terminara ahora. `null`: depende de fotos, series, tipos o reacciones. */
export type AwardPreview = { name: string; shame: boolean; bonusPoints: number; today: string[] | null; after: string[] | null };
/** Cómo queda la fila al escribirla. Si después no coincide, la persona salió y volvió por su cuenta: deshacer no la toca. */
type Joined = { joinedAt: string; groupJoinedAt: string };
export type SeasonPlan = {
  seasonId: string;
  season: string;
  group: string;
  before: TableRow[];
  after: TableRow[];
  /** Nunca estuvieron en la temporada. */
  enter: (Person & Joined & { id: string })[];
  /** Tenían `leftAt`. `outside`: salieron del grupo y volvieron. `season`: salieron de la temporada y siguen en el grupo. */
  back: (Person & Joined & { memberId: string; leftAt: string; from: "outside" | "season" })[];
  /** Reaparecen como "Se fue" o "Descalificado". */
  snapshots: Snapshot[];
  /**
   * La tabla guardada no coincide con quienes compiten hoy: una corrida cortada, o un recálculo que falló al salir
   * alguien. Se recalcula aunque no entre ni vuelva nadie. `null`: coincide.
   */
  stale: { missing: Person[]; extra: Person[] } | null;
  leaderChanges: boolean;
  /** De los que entran o vuelven, cuántos no entrenaron ningún día. `null` si la temporada no empezó. */
  zeroDays: number | null;
  awards: AwardPreview[];
};
export type MembersPlan = { now: string; seasons: SeasonPlan[]; ended: { seasonId: string; season: string; group: string }[] };

const newId = () => `scr${randomBytes(11).toString("hex")}`;
const leaders = (rows: TableRow[]) => rows.filter((r) => r.rank === 1).map((r) => r.userId).sort().join();

export async function planMembers(opts: { now?: Date } = {}): Promise<MembersPlan> {
  const now = opts.now ?? new Date();
  const { prisma } = await import("@/src/lib/db");
  const { statusOfDbSeason } = await import("@/src/server/seasons/lifecycle");
  const rows = await prisma.season.findMany({
    where: { finalizedAt: null },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    include: {
      group: {
        select: {
          name: true,
          timezone: true,
          members: {
            where: { leftAt: null, status: "accepted" },
            orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
            select: { userId: true, joinedAt: true, user: { select: { name: true } } },
          },
        },
      },
      categories: { select: { activityCategoryId: true, weight: true } },
      awards: { orderBy: { id: "asc" }, select: { awardType: true, bonusPoints: true } },
      members: { include: { user: { select: { name: true } } } },
      standings: { orderBy: [{ rank: "asc" }, { userId: "asc" }], include: { user: { select: { name: true } } } },
    },
  });

  const plan: MembersPlan = { now: now.toISOString(), seasons: [], ended: [] };
  for (const s of rows) {
    const label = { seasonId: s.id, season: s.name, group: s.group.name };
    const status = statusOfDbSeason(s, now);
    if (status === "ended") {
      plan.ended.push(label);
      continue;
    }
    const inGroup = new Map(s.group.members.map((m) => [m.userId, m]));
    const inSeason = new Map(s.members.map((m) => [m.userId, m]));
    const names = new Map([...s.members, ...s.group.members].map((m) => [m.userId, m.user.name]));

    const enter = s.group.members.filter((m) => !inSeason.has(m.userId)).map((m) => ({
      id: newId(), userId: m.userId, name: m.user.name, joinedAt: now.toISOString(), groupJoinedAt: m.joinedAt.toISOString(),
    }));
    const back = s.members.flatMap((m) => {
      const g = inGroup.get(m.userId);
      if (!g || !m.leftAt || m.disqualifiedAt) return [];
      const from: "outside" | "season" = g.joinedAt > m.leftAt ? "outside" : "season";
      return [{ memberId: m.id, userId: m.userId, name: m.user.name, leftAt: m.leftAt.toISOString(), from, joinedAt: m.joinedAt.toISOString(), groupJoinedAt: g.joinedAt.toISOString() }];
    });

    const startDate = dbDateToLocalDate(s.startDate);
    const rules: SeasonRules = {
      startDate,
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

    const hasSnapshot = new Set(s.standings.filter((r) => r.state !== "active").map((r) => r.userId));
    const gone = s.members.flatMap((m) => {
      // A un descalificado le falta la fila si se volvió a la foto con el código nuevo ya usado.
      const until = m.disqualifiedAt || !inGroup.has(m.userId) ? (m.leftAt ?? m.disqualifiedAt) : null;
      if (!until || hasSnapshot.has(m.userId)) return [];
      return localDateOf(until, s.group.timezone) >= startDate ? [{ m, until }] : []; // si se fue antes de que empezara, no aparece
    });

    // Quien compite y ya no está en el grupo queda como foto en el próximo recálculo.
    const active = s.members.filter((m) => !m.leftAt && !m.disqualifiedAt && inGroup.has(m.userId)).map((m) => m.userId);
    const memberIds = [...active, ...enter.map((e) => e.userId), ...back.map((b) => b.userId)];
    // Mismo margen en UTC que el recálculo; el motor filtra por día local.
    const activities = await prisma.activity.findMany({
      where: {
        userId: { in: [...memberIds, ...gone.map((g) => g.m.userId)] },
        startedAt: { gte: new Date(s.startDate.getTime() - 86_400_000), lt: new Date(s.endDate.getTime() + 2 * 86_400_000) },
      },
      select: { id: true, userId: true, activityCategoryId: true, startedAt: true, durationMinutes: true, createdAt: true },
    });

    const scoresAfter = computeSeasonScores(rules, memberIds, activities, now);
    const after = scoresAfter.ranked.map((r) => ({
      userId: r.userId,
      name: names.get(r.userId) ?? null,
      rank: r.rank,
      points: r.points,
    }));
    const lastRank = memberIds.length + hasSnapshot.size;
    const snapshots = gone
      .map(({ m, until }) => {
        // Lo que había hecho y cargado hasta que se fue. Si después editó algo, la edición entra: no se guardó cómo era.
        const own = activities.filter((a) => a.userId === m.userId && a.startedAt <= until && a.createdAt <= until);
        const scores = computeSeasonScores(rules, [m.userId], own, until);
        const [t] = scores.totals;
        const totals: StoredTotals = {
          points: m.disqualifiedAt ? 0 : t.points, // sus líneas quedan guardadas: con ellas se le devuelven
          daysTrained: t.daysTrained,
          activities: t.activities,
          minutes: t.minutes,
          weeksGoalMet: t.weeksGoalMet,
          currentStreak: t.currentStreak,
          bestStreak: t.bestStreak,
        };
        return { id: newId(), userId: m.userId, name: m.user.name, leftAt: m.leftAt?.toISOString() ?? null, disqualifiedAt: m.disqualifiedAt?.toISOString() ?? null, leftOn: localDateOf(until, s.group.timezone), totals, lines: scores.lines };
      })
      .sort((a, b) => b.totals.points - a.totals.points || a.userId.localeCompare(b.userId))
      .map((x, i) => ({ ...x, rank: lastRank + i + 1 }));

    const incoming = new Set([...enter, ...back].map((p) => p.userId));
    const scoresToday = computeSeasonScores(rules, active, activities, now);
    const winners = (type: string, scores: typeof scoresAfter) =>
      !isSeasonAwardType(type) || needsAwardContext(type)
        ? null
        : computeAwardWinners(type, scores, activities, rules).map((w) => names.get(w.userId) ?? w.userId).sort();
    const awards: AwardPreview[] = s.awards.flatMap((a) => {
      if (status !== "active" || !isSeasonAwardType(a.awardType)) return [];
      const { name, shame = false } = SEASON_AWARD_INFO[a.awardType];
      return [{ name, shame, bonusPoints: shame ? 0 : a.bonusPoints, today: winners(a.awardType, scoresToday), after: winners(a.awardType, scoresAfter) }];
    });

    const inTable = s.standings.filter((r) => r.state === "active");
    const competing = new Set(active);
    const ranked = new Set(inTable.map((r) => r.userId));
    const missing = active.filter((id) => !ranked.has(id)).map((id) => ({ userId: id, name: names.get(id) ?? null }));
    const extra = inTable.filter((r) => !competing.has(r.userId)).map((r) => ({ userId: r.userId, name: r.user.name }));
    // Una que no empezó y nunca se calculó no tiene tabla: no le falta nada.
    const stale = (missing.length || extra.length) && (status === "active" || s.standings.length) ? { missing, extra } : null;

    const before = inTable.map((r) => ({ userId: r.userId, name: r.user.name, rank: r.rank, points: r.points }));
    plan.seasons.push({
      ...label,
      before,
      after,
      enter,
      back,
      snapshots,
      stale,
      // Sin puntos todavía, están todos empatados: no es un cambio.
      leaderChanges: (enter.length > 0 || back.length > 0 || stale !== null) && (after[0]?.points ?? 0) > 0 && leaders(before) !== leaders(after),
      zeroDays: status === "active" ? scoresAfter.totals.filter((t) => incoming.has(t.userId) && t.daysTrained === 0).length : null,
      awards,
    });
  }
  return plan;
}

/** Sigue afuera como cuando se armó el plan. */
const sameExit = (p: Snapshot, m: { leftAt: Date | null; disqualifiedAt: Date | null } | undefined) =>
  !!m && (m.leftAt?.toISOString() ?? null) === p.leftAt && (m.disqualifiedAt?.toISOString() ?? null) === p.disqualifiedAt;
const changes = (s: SeasonPlan) => s.enter.length + s.back.length + s.snapshots.length > 0 || s.stale !== null;
const who = (p: Person) => p.name ?? p.userId;
const people = (rows: Person[]) => rows.map(who).sort().join(", ");

/**
 * Resume lo que se va a escribir y la tabla que queda. Ata `--apply --expect` a la simulación que se aprobó: si en el
 * medio alguien entra, sale o entrena, es otra. No incluye los ids nuevos ni la hora, que cambian en cada corrida.
 */
export function fingerprintMembers(plan: MembersPlan): string {
  const content = plan.seasons.filter(changes).map((s) => [
    s.seasonId,
    s.enter.map((e) => e.userId).sort(),
    s.back.map((b) => [b.userId, b.leftAt]).sort(),
    s.snapshots.map((p) => [p.userId, p.leftAt, p.disqualifiedAt, Object.entries(p.totals).sort()]),
    s.stale !== null,
    s.after.map((r) => [r.userId, r.rank, r.points]),
  ]);
  return createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 12);
}

function awardLine(a: AwardPreview): string {
  const label = `    ${a.name} (${a.shame ? "de la vergüenza, sin puntos" : a.bonusPoints ? `+${a.bonusPoints} puntos` : "sin puntos"})`;
  if (!a.today || !a.after) return `${label} · no se calcula en la simulación`;
  const [today, after] = [a.today, a.after].map((names) => names.join(", ") || "nadie");
  return `${label} · hoy: ${today} · después: ${after}${today === after ? "" : " · CAMBIA"}`;
}

export function printMembers(plan: MembersPlan, log: Log) {
  const changed = plan.seasons.filter(changes);
  log(`Temporadas que cambian: ${changed.length} · sin cambios: ${plan.seasons.length - changed.length}`);
  for (const s of changed) {
    log("");
    log(`${s.season} · ${s.group} (${s.seasonId})`);
    log(s.leaderChanges ? "  ATENCIÓN: cambia el primer puesto" : "  El primer puesto no cambia");
    for (const e of s.enter) log(`  Entra: ${who(e)}`);
    for (const b of s.back) log(`  Vuelve a competir: ${who(b)} (${b.from === "outside" ? "salió del grupo y volvió" : "había salido de la temporada y sigue en el grupo"})`);
    for (const p of s.snapshots) {
      log(p.disqualifiedAt ? `  Reaparece como "Descalificado": ${who(p)}, sin puntos` : `  Reaparece como "Se fue": ${who(p)}, ${p.totals.points} puntos (se fue el ${p.leftOn})`);
    }
    if (s.stale) {
      log("  La tabla guardada no coincide con quienes compiten: se recalcula");
      if (s.stale.missing.length) log(`    Compiten y no están en la tabla: ${people(s.stale.missing)}`);
      if (s.stale.extra.length) log(`    Están en la tabla y ya no compiten: ${people(s.stale.extra)}`);
    }
    const incoming = s.enter.length + s.back.length;
    if (incoming && s.zeroDays !== null) log(`  Entran o vuelven con 0 días entrenados: ${s.zeroDays} de ${incoming}`);
    if (s.awards.length) log("  Premios, si terminara ahora:");
    for (const a of s.awards) log(awardLine(a));
    const old = new Map(s.before.map((r) => [r.userId, r]));
    log("  Antes:");
    for (const r of s.before) log(`    ${r.rank}. ${who(r)} · ${r.points}`);
    log("  Después:");
    for (const r of s.after) {
      const o = old.get(r.userId);
      const note = !o ? " · nuevo" : o.rank !== r.rank || o.points !== r.points ? ` · antes ${o.rank}.º con ${o.points}` : "";
      log(`    ${r.rank}. ${who(r)} · ${r.points}${note}`);
    }
  }
  if (changed.some((s) => s.snapshots.some((p) => !p.disqualifiedAt))) {
    log("");
    log('Los puntos de quien "Se fue" son reconstruidos, con los entrenamientos y las reglas de hoy hasta su fecha de salida.');
  }
  if (plan.ended.length) {
    log("");
    log(`Terminadas sin publicar, no se tocan: ${plan.ended.length}`);
    for (const s of plan.ended) log(`  ${s.season} · ${s.group} (${s.seasonId})`);
  }
}

/** Cada temporada va en una sola transacción: si se corta, queda entera como estaba y la próxima corrida la hace. */
export async function applyMembers(plan: MembersPlan, save: SaveRevert<SeasonPlan[]>, log: Log = () => {}): Promise<void> {
  const seasons = plan.seasons.filter(changes);
  if (!seasons.length) return;
  save(seasons);
  const now = new Date(plan.now);
  const { prisma } = await import("@/src/lib/db");
  const { lockSeason, recomputeWithin, TX_OPTS } = await import("@/src/server/scoring/recompute");
  const { statusOfDbSeason } = await import("@/src/server/seasons/lifecycle");
  for (const s of seasons) {
    const done = await prisma.$transaction(async (tx) => {
      if (!(await lockSeason(tx, s.seasonId))) return false;
      const season = await tx.season.findUniqueOrThrow({
        where: { id: s.seasonId },
        select: {
          startDate: true, endDate: true, finalizedAt: true,
          group: { select: { timezone: true, members: { where: { leftAt: null, status: "accepted" }, select: { userId: true } } } },
        },
      });
      const status = statusOfDbSeason(season, now);
      if (status === "ended" || status === "finalized") return false; // se cerró entre el plan y la escritura
      const inGroup = new Set(season.group.members.map((m) => m.userId));
      const enter = s.enter.filter((e) => inGroup.has(e.userId));
      const back = s.back.filter((b) => inGroup.has(b.userId));
      await tx.seasonMember.createMany({ data: enter.map((e) => ({ id: e.id, seasonId: s.seasonId, userId: e.userId, joinedAt: new Date(e.joinedAt) })), skipDuplicates: true });
      await tx.seasonMember.updateMany({ where: { id: { in: back.map((b) => b.memberId) }, disqualifiedAt: null }, data: { leftAt: null } });
      // Antes de recalcular: después, la fila que quedó de cuando alguien competía también dice "Se fue".
      const frozen = await tx.seasonStanding.findMany({ where: { seasonId: s.seasonId, state: { not: "active" } }, select: { userId: true } });
      if (enter.length || back.length || s.stale) await recomputeWithin(tx, s.seasonId, now);

      // Las fotos van al final: un recálculo del código viejo las borraría. Llevan sus líneas, como las de quien
      // se va con el código nuevo: de ahí salen las semanas cumplidas y los puntos que vuelven al revertir.
      const members = await tx.seasonMember.findMany({
        where: { seasonId: s.seasonId, userId: { in: s.snapshots.map((p) => p.userId) } },
        select: { userId: true, leftAt: true, disqualifiedAt: true },
      });
      const memberOf = new Map(members.map((m) => [m.userId, m]));
      const taken = new Set(frozen.map((r) => r.userId));
      // La fila de quien ya no está y quedó como si compitiera se reemplaza por la foto. Una foto anterior no se pisa.
      const fresh = s.snapshots.filter((p) => !taken.has(p.userId) && sameExit(p, memberOf.get(p.userId)));
      const userId = { in: fresh.map((p) => p.userId) };
      await tx.scoreEntry.deleteMany({ where: { seasonId: s.seasonId, kind: { not: "award" }, userId } });
      await tx.seasonStanding.deleteMany({ where: { seasonId: s.seasonId, userId } });
      await tx.scoreEntry.createMany({
        data: fresh.flatMap((p) => p.lines.map((l) => ({ ...l, seasonId: s.seasonId, detail: l.detail ? (l.detail as Prisma.InputJsonValue) : Prisma.DbNull }))),
      });
      await tx.seasonStanding.createMany({
        data: fresh.map((p) => ({ id: p.id, seasonId: s.seasonId, userId: p.userId, rank: p.rank, state: p.disqualifiedAt ? ("disqualified" as const) : ("left" as const), ...p.totals })),
      });
      return true;
    }, TX_OPTS);
    if (!done) log(`  ${s.season}: ya terminó, se cerró o se borró, no se toca`);
  }
}

export const AUTO_ENROLL_WARNING =
  "Esto sirve solo con el código anterior desplegado: con el nuevo, el próximo recálculo vuelve a sumar a todo el grupo.";

/**
 * Saca lo que agregó `applyMembers`. No recalcula: el recálculo da de alta a todo el grupo y los volvería a sumar.
 * No toca a quien cambió después (salió, volvió a entrar, lo descalificaron): lo nombra y sigue.
 * Orden de la vuelta atrás: primero el código anterior, después esto.
 */
export async function revertMembers(seasons: SeasonPlan[], log: Log, opts: { now?: Date } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  let undone = 0;
  const { prisma } = await import("@/src/lib/db");
  const { lockSeason, settleStandings, TX_OPTS } = await import("@/src/server/scoring/recompute");
  const { statusOfDbSeason } = await import("@/src/server/seasons/lifecycle");
  for (const s of seasons) {
    const changed = await prisma.$transaction(async (tx) => {
      if (!(await lockSeason(tx, s.seasonId))) return null;
      const season = await tx.season.findUniqueOrThrow({
        where: { id: s.seasonId },
        select: {
          startDate: true, endDate: true, finalizedAt: true, members: true,
          group: { select: { timezone: true, members: { where: { leftAt: null, status: "accepted" }, select: { userId: true, joinedAt: true } } } },
          standings: { where: { state: { not: "active" } }, select: { id: true } },
        },
      });
      const status = statusOfDbSeason(season, now);
      if (status === "ended" || status === "finalized") return null;
      const rows = new Map(season.members.map((m) => [m.userId, m]));
      const joined = new Map(season.group.members.map((m) => [m.userId, m.joinedAt.toISOString()]));
      const photos = new Set(season.standings.map((r) => r.id));
      const keep: Person[] = [];
      /** Está como la dejó `applyMembers`. */
      const same = (p: Person & Joined, id: string) => {
        const m = rows.get(p.userId);
        return m?.id === id && !m.leftAt && !m.disqualifiedAt && m.joinedAt.toISOString() === p.joinedAt && joined.get(p.userId) === p.groupJoinedAt;
      };
      const enter = s.enter.filter((e) => {
        if (same(e, e.id)) return true;
        if (rows.has(e.userId)) keep.push(e);
        return false;
      });
      const back = s.back.filter((b) => {
        if (same(b, b.memberId)) return true;
        const m = rows.get(b.userId);
        const untouched = m && !m.disqualifiedAt && m.leftAt?.toISOString() === b.leftAt; // esa temporada no llegó a escribirse
        if (m && !untouched) keep.push(b);
        return false;
      });
      const gone = s.snapshots.filter((p) => {
        const m = rows.get(p.userId);
        if (sameExit(p, m)) return photos.has(p.id);
        if (m) keep.push(p);
        return false;
      });
      const userId = { in: [...enter, ...back, ...gone].map((p) => p.userId) };
      await tx.scoreEntry.deleteMany({ where: { seasonId: s.seasonId, userId } });
      await tx.seasonStanding.deleteMany({ where: { seasonId: s.seasonId, userId } });
      await tx.seasonMember.deleteMany({ where: { id: { in: enter.map((e) => e.id) } } });
      for (const b of back) await tx.seasonMember.update({ where: { id: b.memberId }, data: { leftAt: new Date(b.leftAt) } });
      await settleStandings(tx, s.seasonId);
      return keep;
    }, TX_OPTS);
    if (changed) undone++;
    else log(`  ${s.season}: ya terminó, se cerró o se borró, no se toca`);
    if (changed?.length) log(`  ${s.season}: cambiaron después y no se tocan: ${people(changed)}`);
  }
  if (undone) log(AUTO_ENROLL_WARNING);
}

export type MembersSnapshot = {
  seasons: {
    seasonId: string;
    season: string;
    /** Todas las filas, compitan o no. */
    members: { id: string; seasonId: string; userId: string; leftAt: string | null }[];
    /** Quiénes estaban en el grupo: a quien entró o volvió después no se lo toca. */
    inGroup: string[];
    /** La tabla de ese momento. No se restaura: es para comparar dos fotos. */
    table: TableRow[];
  }[];
};

/** La membresía de cada temporada sin cerrar. Solo lee, y solo columnas que ya existían: corre también sin las migraciones nuevas. */
export async function takeMembersSnapshot(): Promise<MembersSnapshot> {
  const { prisma } = await import("@/src/lib/db");
  const rows = await prisma.season.findMany({
    where: { finalizedAt: null },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      members: { orderBy: { id: "asc" }, select: { id: true, seasonId: true, userId: true, leftAt: true } },
      group: { select: { members: { where: { leftAt: null, status: "accepted" }, orderBy: { userId: "asc" }, select: { userId: true } } } },
      standings: { orderBy: [{ rank: "asc" }, { userId: "asc" }], select: { userId: true, rank: true, points: true, user: { select: { name: true } } } },
    },
  });
  return {
    seasons: rows.map((s) => ({
      seasonId: s.id,
      season: s.name,
      members: s.members.map((m) => ({ ...m, leftAt: m.leftAt?.toISOString() ?? null })),
      inGroup: s.group.members.map((m) => m.userId),
      table: s.standings.map((r) => ({ userId: r.userId, name: r.user.name, rank: r.rank, points: r.points })),
    })),
  };
}

/**
 * Deja la membresía de las temporadas que no terminaron como en la foto: saca las altas que no estaban y repone `leftAt`.
 * Cubre también lo que escribió `--apply`. No recalcula, por lo mismo que `revertMembers`.
 * No toca a quien entró o volvió al grupo después de la foto, ni a los descalificados, ni devuelve a quien se fue después.
 * Las filas que no compiten se borran con sus líneas: el código anterior las mostraría compitiendo. Si después se
 * vuelve a publicar el código nuevo, `--apply` las rehace: es una reconstrucción, no lo que tenían guardado.
 */
export async function restoreMembers(snapshot: MembersSnapshot, log: Log, opts: { now?: Date } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  let undone = 0;
  const { prisma } = await import("@/src/lib/db");
  const { lockSeason, settleStandings, TX_OPTS } = await import("@/src/server/scoring/recompute");
  const { statusOfDbSeason } = await import("@/src/server/seasons/lifecycle");
  for (const s of snapshot.seasons) {
    const done = await prisma.$transaction(async (tx) => {
      if (!(await lockSeason(tx, s.seasonId))) return null;
      const season = await tx.season.findUniqueOrThrow({
        where: { id: s.seasonId },
        select: { startDate: true, endDate: true, finalizedAt: true, members: { include: { user: { select: { name: true } } } }, group: { select: { timezone: true, members: { where: { leftAt: null, status: "accepted" }, select: { userId: true } } } } },
      });
      const status = statusOfDbSeason(season, now);
      if (status === "ended" || status === "finalized") return null;
      const old = new Map(s.members.map((m) => [m.userId, m]));
      const wasInGroup = new Set(s.inGroup);
      const arrived = new Set(season.group.members.map((m) => m.userId).filter((id) => !wasInGroup.has(id)));
      const mine = season.members.filter((m) => !m.disqualifiedAt && !arrived.has(m.userId));
      const added = mine.filter((m) => !old.has(m.userId));
      const back = mine.flatMap((m) => {
        const leftAt = old.get(m.userId)?.leftAt;
        return leftAt && !m.leftAt ? [{ id: m.id, userId: m.userId, leftAt: new Date(leftAt) }] : [];
      });
      const frozen = await tx.seasonStanding.findMany({ where: { seasonId: s.seasonId, state: { not: "active" } }, select: { userId: true } });
      const userId = { in: [...added, ...back, ...frozen].map((p) => p.userId) };
      await tx.scoreEntry.deleteMany({ where: { seasonId: s.seasonId, userId } });
      await tx.seasonStanding.deleteMany({ where: { seasonId: s.seasonId, userId } });
      await tx.seasonMember.deleteMany({ where: { id: { in: added.map((m) => m.id) } } });
      for (const b of back) await tx.seasonMember.update({ where: { id: b.id }, data: { leftAt: b.leftAt } });
      await settleStandings(tx, s.seasonId);
      const kept = season.members.filter((m) => arrived.has(m.userId) && !m.leftAt && !m.disqualifiedAt).map((m) => m.user.name ?? m.userId);
      return { added: added.length, back: back.length, kept: kept.sort() };
    }, TX_OPTS);
    if (done) undone++;
    log(done ? `  ${s.season}: salen ${done.added}, vuelven a su fecha de salida ${done.back}` : `  ${s.season}: ya terminó, se cerró o se borró, no se toca`);
    if (done?.kept.length) log(`    Siguen compitiendo, porque entraron o volvieron al grupo después de la foto: ${done.kept.join(", ")}`);
  }
  const later = await prisma.season.findMany({
    where: { finalizedAt: null, id: { notIn: snapshot.seasons.map((s) => s.seasonId) } },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: { name: true },
  });
  for (const s of later) log(`  ${s.name}: se creó después de la foto, no se toca`);
  if (undone) log(AUTO_ENROLL_WARNING);
}

export const enrollSeasonMembers: DataScript<MembersPlan, SeasonPlan[], MembersSnapshot> = {
  name: "enroll-season-members",
  plan: () => planMembers(),
  print: printMembers,
  fingerprint: fingerprintMembers,
  apply: applyMembers,
  revert: revertMembers,
  snapshot: { take: takeMembersSnapshot, restore: (data, log) => restoreMembers(data, log) },
};
runIfMain(enrollSeasonMembers);
