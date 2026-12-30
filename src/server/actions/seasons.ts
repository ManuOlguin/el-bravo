"use server";
/**
 * Server Actions de temporadas (roadmap D3/D10, plan W1-1 Task 4).
 * Toda mutación que afecta puntos termina en `recomputeSeason` (o finalizar/reabrir, que recalculan adentro).
 */
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { dbDateToLocalDate, localDateOf, localDateToDbDate } from "@/src/lib/time";
import { requireGroupAdmin, requireGroupOwner, requireUser, AuthError } from "@/src/server/auth/dal";
import { awardSeasonBadges } from "@/src/server/badges/award";
import { ok, fail, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { seasonInputSchema, type SeasonInput } from "@/src/schemas/season";
import { activeRole, lockGroup } from "@/src/server/groups/membership";
import { finalizeSeason, lockSeason, publishSeasonResults, recomputeSeason, reopenSeason, TX_OPTS } from "@/src/server/scoring/recompute";
import { RULE_KEYS, resolveAwardView, seasonChanges, type RuleKey, type SeasonChanges } from "@/src/server/seasons/changes";
import { signPdfToken } from "@/src/server/seasons/pdf/token";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import type { SeasonStatus } from "@/src/server/seasons/status";
import { emitSeasonClosedEarly, emitSeasonPublished, emitSeasonRulesChanged } from "@/src/server/notifications";

/** Las notificaciones nunca rompen la acción. */
async function quietly(what: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.error(`[notifications] ${what}`, e);
  }
}

type Tx = Prisma.TransactionClient;

/** Error de negocio dentro de una transacción: se traduce a `fail(message)` y hace rollback. */
class SeasonRuleError extends Error {}

type Role = "admin" | "owner";

async function loadSeason(seasonId: string, db: Tx | typeof prisma = prisma) {
  const s = await db.season.findUnique({
    where: { id: seasonId },
    select: {
      id: true, name: true, groupId: true, startDate: true, endDate: true, finalizedAt: true, resultsReveal: true, resultsPublishedAt: true,
      pointsVisibility: true, showAwards: true, showAwardPoints: true, showAwardLeaders: true,
      group: { select: { timezone: true } },
    },
  });
  if (!s) throw new AuthError("NOT_FOUND");
  return { ...s, status: statusOfDbSeason(s) };
}

async function assertRole(tx: Tx, groupId: string, userId: string, need: Role) {
  if ((await activeRole(tx, groupId, userId)) !== "admin") throw new AuthError("FORBIDDEN");
  if (need === "admin") return;
  const g = await tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { ownerId: true } });
  if (g.ownerId !== userId) throw new AuthError("FORBIDDEN");
}

/**
 * Lo que se miró antes de la transacción pudo cambiar: con el grupo y la temporada bloqueados, en ese orden, la relee y
 * revisa el permiso de nuevo. `need` recibe la releída: qué hace falta puede depender de si ya empezó.
 */
async function lockAndRecheck(tx: Tx, p: { seasonId: string; groupId: string; userId: string; need: Role | ((s: LoadedSeason) => Role) }): Promise<LoadedSeason> {
  await lockGroup(tx, p.groupId);
  if (!(await lockSeason(tx, p.seasonId))) throw new AuthError("NOT_FOUND");
  const s = await loadSeason(p.seasonId, tx);
  await assertRole(tx, p.groupId, p.userId, typeof p.need === "function" ? p.need(s) : p.need);
  return s;
}
type LoadedSeason = Awaited<ReturnType<typeof loadSeason>>;

function revalidateGroup(groupId: string) {
  revalidatePath(`/group/${groupId}`);
}

async function assertNoOverlap(tx: Tx, groupId: string, start: Date, end: Date, excludeSeasonId?: string) {
  const other = await tx.season.findFirst({
    where: { groupId, ...(excludeSeasonId ? { id: { not: excludeSeasonId } } : {}), startDate: { lte: end }, endDate: { gte: start } },
    select: { name: true },
  });
  if (other) throw new SeasonRuleError(`Las fechas se superponen con la temporada "${other.name}"`);
}

async function assertCategories(tx: Tx, ids: string[]) {
  const found = await tx.activityCategory.count({ where: { id: { in: ids }, isActive: true } });
  if (found !== ids.length) throw new SeasonRuleError("Algún tipo de actividad no es válido");
}

function seasonData(d: SeasonInput) {
  return {
    name: d.name,
    description: d.description ? d.description : null,
    startDate: localDateToDbDate(d.startDate),
    endDate: localDateToDbDate(d.endDate),
    weeklyGoal: d.weeklyGoal,
    minDailyMinutes: d.minDailyMinutes,
    ...(d.rules ?? {}),
  };
}

/** El final cambió sin que sea cerrar antes: con la temporada en juego se corre para adelante; terminada, para cualquier lado. */
const datesMoved = (status: SeasonStatus, c: SeasonChanges) => c.endLater || (status === "ended" && c.endEarlier);

function message(status: SeasonStatus, c: SeasonChanges): string {
  if (status === "active" && c.endEarlier) return "Adelantaste el final. Le llegó una notificación al grupo";
  if (status !== "upcoming" && (c.rules || datesMoved(status, c))) return "Guardaste los cambios. Le llegó una notificación al grupo";
  return "Guardaste los cambios";
}

async function withRules<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof SeasonRuleError) return fail(e.message);
    throw e;
  }
}

const seasonAction = <T>(fn: () => Promise<ActionResult<T>>) => runAction(() => withRules(fn));

export async function createSeasonAction(input: SeasonInput): Promise<ActionResult<{ seasonId: string }>> {
  return runAction(() =>
    withRules(async () => {
      await requireUser(); // sesión antes de validar o tocar la DB
      const parsed = parseInput(seasonInputSchema, input);
      if (!parsed.ok) return parsed.result;
      const d = parsed.data;
      const user = await requireGroupAdmin(d.groupId);
      const data = seasonData(d);
      const mode = d.pointsVisibility ?? "all";
      const view = resolveAwardView({ showAwards: false, showAwardPoints: false, showAwardLeaders: false }, d, mode);
      if (!view.ok) return fail(view.error);

      const season = await prisma.$transaction(async (tx) => {
        await lockGroup(tx, d.groupId);
        await assertRole(tx, d.groupId, user.id, "admin");
        await assertCategories(tx, d.categories.map((c) => c.activityCategoryId));
        await assertNoOverlap(tx, d.groupId, data.startDate, data.endDate);
        return tx.season.create({
          data: {
            ...data,
            ...view.value,
            pointsVisibility: mode,
            resultsReveal: "manual",
            groupId: d.groupId,
            createdBy: user.id,
            categories: { create: d.categories.map((c) => ({ activityCategoryId: c.activityCategoryId, weight: c.weight })) },
            awards: { create: d.awards.map((a) => ({ awardType: a.awardType, bonusPoints: a.bonusPoints })) },
            members: { create: [{ userId: user.id }] },
          },
          select: { id: true },
        });
      }, TX_OPTS);

      await recomputeSeason(season.id);
      revalidateGroup(d.groupId);
      return ok({ seasonId: season.id }, `Creaste ${d.name}`);
    })
  );
}

export async function updateSeasonAction(seasonId: string, input: SeasonInput): Promise<ActionResult<void>> {
  return runAction(() =>
    withRules(async () => {
      await requireUser(); // sesión antes de validar o tocar la DB
      const parsed = parseInput(seasonInputSchema, input);
      if (!parsed.ok) return parsed.result;
      const d = parsed.data;
      const current = await loadSeason(seasonId);
      const user = await requireGroupAdmin(current.groupId);
      if (d.groupId !== current.groupId) return fail("La temporada no es de este grupo");
      const data = seasonData(d);
      const today = localDateOf(new Date(), current.group.timezone);

      const { status, reveal, changes } = await prisma.$transaction(async (tx) => {
        const now = await lockAndRecheck(tx, {
          seasonId, groupId: current.groupId, userId: user.id,
          // Terminada y sin cerrar, el resultado ya está puesto: cambiarla es del dueño.
          need: (s) => (s.status === "ended" ? "owner" : "admin"),
        });
        const started = now.status !== "upcoming";
        const mode = d.pointsVisibility ?? now.pointsVisibility;
        if (started && mode !== now.pointsVisibility) throw new SeasonRuleError("Ya empezó: no se puede cambiar quién ve los puntos.");
        const view = resolveAwardView(now, d, mode);
        if (!view.ok) throw new SeasonRuleError(view.error);
        if (started && d.startDate !== dbDateToLocalDate(now.startDate)) throw new SeasonRuleError("Ya empezó: la fecha de inicio no se puede cambiar.");
        const before = await tx.season.findUniqueOrThrow({ where: { id: seasonId }, include: { categories: true, awards: true } });
        if (before.finalizedAt) throw new SeasonRuleError("La temporada está finalizada. Reabrila para editarla.");
        await assertCategories(tx, d.categories.map((c) => c.activityCategoryId));
        await assertNoOverlap(tx, current.groupId, data.startDate, data.endDate, seasonId);
        await tx.season.update({
          where: { id: seasonId },
          data: {
            ...data,
            ...view.value,
            pointsVisibility: mode,
            // Una vieja que se publicaba sola deja de hacerlo si tapa los puntos: al final hay entrega.
            ...(mode === "all" ? {} : { resultsReveal: "manual" as const }),
            categories: { deleteMany: {}, create: d.categories.map((c) => ({ activityCategoryId: c.activityCategoryId, weight: c.weight })) },
            // Sin finalizar todavía no hay ganadores: reemplazar los premios es seguro.
            awards: { deleteMany: {}, create: d.awards.map((a) => ({ awardType: a.awardType, bonusPoints: a.bonusPoints })) },
          },
        });
        const changes = seasonChanges(
          {
            startDate: dbDateToLocalDate(before.startDate),
            endDate: dbDateToLocalDate(before.endDate),
            rules: Object.fromEntries(RULE_KEYS.map((k) => [k, before[k]])) as Record<RuleKey, number>,
            categories: before.categories.map((c) => ({ activityCategoryId: c.activityCategoryId, weight: Number(c.weight) })),
            awards: before.awards.map((a) => ({ awardType: a.awardType, bonusPoints: a.bonusPoints })),
          },
          { startDate: d.startDate, endDate: d.endDate, rules: { weeklyGoal: d.weeklyGoal, minDailyMinutes: d.minDailyMinutes, ...d.rules }, categories: d.categories, awards: d.awards }
        );
        return { status: now.status, reveal: now.resultsReveal, changes };
      }, TX_OPTS);
      const closesNow = status === "active" && d.endDate < today;
      if (closesNow) {
        await finalizeSeason(seasonId, { publish: reveal === "auto" });
        if (reveal === "auto") await quietly("season badges", () => awardSeasonBadges(seasonId));
      } else await recomputeSeason(seasonId);
      if (status === "active" && changes.endEarlier) await quietly("closed early", () => emitSeasonClosedEarly(seasonId, user.id));
      // Terminada y sin cerrar también: los puntos cambian y nadie los ve cambiar.
      if (status !== "upcoming" && (changes.rules || datesMoved(status, changes))) {
        await quietly("rules changed", () => emitSeasonRulesChanged(seasonId, user.id, changes.rules ? "rules" : "dates"));
      }
      revalidateGroup(current.groupId);
      return ok(undefined, message(status, changes));
    })
  );
}

export async function deleteSeasonAction(seasonId: string): Promise<ActionResult<void>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const user = await requireGroupAdmin(s.groupId);
    await prisma.$transaction(async (tx) => {
      await lockAndRecheck(tx, { seasonId, groupId: s.groupId, userId: user.id, need: (now) => (now.status === "upcoming" ? "admin" : "owner") });
      await tx.season.delete({ where: { id: seasonId } });
    }, TX_OPTS);
    revalidateGroup(s.groupId);
    return ok(undefined, `Borraste ${s.name}`);
  });
}

/** Admin: finaliza (también antes de la fecha de fin). Publica sola si `resultsReveal` es `auto`. */
export async function finalizeSeasonAction(seasonId: string): Promise<ActionResult<void>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const user = await requireGroupAdmin(s.groupId);
    let status = s.status;
    const publish = s.resultsReveal === "auto";
    const closed = await finalizeSeason(seasonId, {
      publish,
      authorize: async (tx) => {
        const now = await lockAndRecheck(tx, { seasonId, groupId: s.groupId, userId: user.id, need: "admin" });
        if (now.status === "upcoming") throw new SeasonRuleError("La temporada todavía no empezó");
        // Cambió cómo se entregan: cerrar con lo de antes podría publicar lo que ahora se tapa.
        if (now.resultsReveal !== s.resultsReveal) throw new SeasonRuleError("La temporada cambió recién. Probá de nuevo.");
        status = now.status;
      },
    });
    if (closed && status === "active") await quietly("closed early", () => emitSeasonClosedEarly(seasonId, user.id));
    if (closed && publish) {
      await quietly("season published", () => emitSeasonPublished(seasonId));
      await quietly("season badges", () => awardSeasonBadges(seasonId));
    }
    revalidateGroup(s.groupId);
    return ok(undefined, `Cerraste ${s.name}`);
  });
}

const REOPENED = "La reabrieron recién. Los resultados se ven cuando se vuelva a cerrar.";

/** Hace algo con los resultados de una terminada. Si el cron todavía no pasó, la cierra antes, con el mismo permiso. */
async function onClosedSeason(s: LoadedSeason, userId: string, write: (tx: Tx) => Promise<unknown>): Promise<void> {
  const check = async (tx: Tx) => {
    const now = await lockAndRecheck(tx, { seasonId: s.id, groupId: s.groupId, userId, need: "admin" });
    if (now.status === "upcoming" || now.status === "active") throw new SeasonRuleError(s.finalizedAt ? REOPENED : "La temporada todavía no terminó");
    return now;
  };
  if (s.status !== "finalized") await finalizeSeason(s.id, { publish: false, authorize: check });
  await prisma.$transaction(async (tx) => {
    if (!(await check(tx)).finalizedAt) throw new SeasonRuleError(REOPENED);
    await write(tx);
  }, TX_OPTS);
}

/** La primera apertura queda; las siguientes no la pisan. Publicada, ya no hay nada que registrar. */
async function markOpened(tx: Tx, seasonId: string, userId: string) {
  await tx.season.updateMany({
    where: { id: seasonId, finalizedAt: { not: null }, resultsOpenedAt: null, resultsPublishedAt: null },
    data: { resultsOpenedAt: new Date(), resultsOpenedById: userId },
  });
}

/** Admin: ver los resultados antes de entregarlos. Queda quién y cuándo, y el grupo lo ve. */
export async function openSeasonResultsAction(seasonId: string): Promise<ActionResult<void>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const user = await requireGroupAdmin(s.groupId);
    await onClosedSeason(s, user.id, (tx) => markOpened(tx, seasonId, user.id));
    revalidateGroup(s.groupId);
    return ok(undefined);
  });
}

export async function publishSeasonResultsAction(seasonId: string, delivery?: "app" | "in_person"): Promise<ActionResult<void>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const user = await requireGroupAdmin(s.groupId);
    await onClosedSeason(s, user.id, async (tx) => {
      if (delivery === "app" || delivery === "in_person") await tx.season.update({ where: { id: seasonId }, data: { resultsDelivery: delivery } });
      await publishSeasonResults(seasonId, { db: tx });
    });
    await quietly("season published", () => emitSeasonPublished(seasonId));
    await quietly("season badges", () => awardSeasonBadges(seasonId));
    revalidateGroup(s.groupId);
    return ok(undefined, "Publicaste los resultados");
  });
}

/** Admin: un link al PDF o al archivo de datos, que vence a los 2 minutos y sirve una sola vez. Pedirlo no abre los resultados: eso queda registrado al bajarlo. */
export async function requestResultsPdfAction(seasonId: string, format: "pdf" | "json" = "pdf"): Promise<ActionResult<{ url: string; fileName: string }>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const user = await requireGroupAdmin(s.groupId);
    const nonce = randomUUID();
    await onClosedSeason(s, user.id, (tx) => tx.season.update({ where: { id: seasonId }, data: { resultsPdfNonce: nonce } }));
    revalidateGroup(s.groupId);
    const token = await signPdfToken({ seasonId, userId: user.id, nonce });
    const extension = format === "json" ? "json" : "pdf";
    return ok({ url: `/api/seasons/${seasonId}/results.${extension}?token=${encodeURIComponent(token)}`, fileName: `${s.name}.${extension}` });
  });
}

/** Dueño: vuelve atrás el cierre y la entrega, y recalcula. El grupo recibe una notificación. */
export async function reopenSeasonAction(seasonId: string): Promise<ActionResult<void>> {
  return seasonAction(async () => {
    await requireUser(); // sesión antes de buscar la temporada
    const s = await loadSeason(seasonId);
    const { user } = await requireGroupOwner(s.groupId);
    await reopenSeason(seasonId, {
      authorize: async (tx) => {
        const now = await lockAndRecheck(tx, { seasonId, groupId: s.groupId, userId: user.id, need: "owner" });
        if (!now.finalizedAt) throw new SeasonRuleError("La temporada no está cerrada");
      },
    });
    await quietly("season reopened", () => emitSeasonRulesChanged(seasonId, user.id, "reopened"));
    await quietly("season badges", () => awardSeasonBadges(seasonId));
    revalidateGroup(s.groupId);
    return ok(undefined, `Reabriste ${s.name}`);
  });
}
