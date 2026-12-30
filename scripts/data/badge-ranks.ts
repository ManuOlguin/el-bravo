/**
 * Insignias por rango: carga el catálogo de 34 (Bronce, Plata, Oro y Platino) y le pone a cada persona las que ya
 * tendría por lo que hizo. No manda notificaciones. Se corre DESPUÉS del deploy: el código viejo avisaría de cada una.
 *
 *   npx tsx scripts/data/badge-ranks.ts [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import type { Badge, BadgeLevel } from "@prisma/client";
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

const RANKS = ["sin ganar", "Bronce", "Plata", "Oro", "Platino"];
/** Desde una máquina lejos de la base cada consulta tarda, y el recálculo de una persona son muchas. */
const FAR_DB_TIMEOUT_MS = 180_000;

export type BadgeRanksPlan = {
  /** Insignias que no están en la base. */
  create: string[];
  /** Las que están y cambian: umbrales, nombre, orden… */
  update: string[];
  /** Las que dejan de mostrarse. */
  retire: string[];
  people: { userId: string; writes: number; ranks: { name: string; from: number; to: number }[] }[];
};
export type BadgeRanksRevert = {
  created: string[];
  badges: (Badge & { levels: Pick<BadgeLevel, "level" | "threshold">[] })[];
  dates: { userId: string; badgeId: string; level: number; achievedAt: string | null }[];
};

const people = async () => (await import("@/src/lib/db")).prisma.user.findMany({ where: { deletedAt: null }, orderBy: { id: "asc" }, select: { id: true, timezone: true } });
const catalogRows = async () => (await import("@/src/lib/db")).prisma.badge.findMany({ orderBy: { code: "asc" }, include: { levels: { orderBy: { level: "asc" }, select: { level: true, threshold: true } } } });

/** Con las claves en orden: la columna JSON no guarda el de la siembra. */
const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

export async function planBadgeRanks(): Promise<BadgeRanksPlan> {
  const { prisma } = await import("@/src/lib/db");
  const { BADGES } = await import("@/prisma/seed/badges");
  const { planUserBadges } = await import("@/src/server/badges/recompute");
  const rows = new Map((await catalogRows()).map((b) => [b.code, b]));
  const plan: BadgeRanksPlan = { create: [], update: [], retire: [], people: [] };
  for (const [i, b] of BADGES.entries()) {
    const row = rows.get(b.code);
    if (!row) plan.create.push(b.code);
    else {
      const want = [b.name, b.description, b.metric, b.params, b.iconKey, i + 1, true, b.levels];
      const has = [row.name, row.description, row.metric, row.params ?? {}, row.iconKey, row.sortOrder, row.isActive, row.levels.map((l) => l.threshold)];
      if (stable(want) !== stable(has)) plan.update.push(b.code);
    }
  }
  const codes = new Set(BADGES.map((b) => b.code));
  plan.retire = [...rows.values()].filter((r) => r.isActive && !codes.has(r.code)).map((r) => r.code);

  // La que todavía no está en la base no tiene id: con su código alcanza para simular.
  const defs = BADGES.map((b) => ({ ...b, id: rows.get(b.code)?.id ?? b.code, levels: b.levels.map((threshold, i) => ({ level: i + 1, threshold })) }));
  const byId = new Map(defs.map((d) => [d.id, d]));
  for (const user of await people()) {
    const { writes } = await planUserBadges(prisma, user, defs);
    if (!writes.length) continue;
    const before = new Map((await prisma.userBadge.findMany({ where: { userId: user.id } })).map((ub) => [ub.badgeId, ub.level]));
    const ranks = writes.map((w) => ({ name: byId.get(w.badgeId)!.name, from: before.get(w.badgeId) ?? 0, to: w.level })).filter((r) => r.from !== r.to);
    plan.people.push({ userId: user.id, writes: writes.length, ranks });
  }
  return plan;
}

export function printBadgeRanks(plan: BadgeRanksPlan, log: Log) {
  log(`Insignias nuevas: ${plan.create.length}`);
  log(`Insignias que cambian: ${plan.update.length}`);
  if (plan.retire.length) log(`Insignias que dejan de mostrarse: ${plan.retire.join(", ")}`);
  log(`Personas que se recalculan: ${plan.people.length}. No se manda ningún aviso.`);
  for (const p of plan.people) {
    log(`  ${p.userId}: ${p.ranks.map((r) => `${r.name} ${r.from ? `de ${RANKS[r.from]} a ` : ""}${RANKS[r.to]}`).join(", ") || "ningún rango nuevo"}`);
  }
}

const isEmpty = (p: BadgeRanksPlan) => !p.create.length && !p.update.length && !p.retire.length && !p.people.length;

export async function applyBadgeRanks(plan: BadgeRanksPlan, save: SaveRevert<BadgeRanksRevert>): Promise<void> {
  if (isEmpty(plan)) return;
  const { prisma } = await import("@/src/lib/db");
  const { seedBadges } = await import("@/prisma/seed/badges");
  const { recomputeUserBadges } = await import("@/src/server/badges/recompute");
  const dates = await prisma.userBadge.findMany({ select: { userId: true, badgeId: true, level: true, achievedAt: true } });
  save({ created: plan.create, badges: await catalogRows(), dates: dates.map((d) => ({ ...d, achievedAt: d.achievedAt?.toISOString() ?? null })) });
  await seedBadges(prisma);
  for (const { id } of await people()) await recomputeUserBadges(id, { timeoutMs: FAR_DB_TIMEOUT_MS });
}

/** Vuelve al catálogo anterior y recalcula con él: quien entrenó después no pierde lo que sumó. */
export async function revertBadgeRanks(data: BadgeRanksRevert, log: Log): Promise<void> {
  const { prisma } = await import("@/src/lib/db");
  const { recomputeUserBadges } = await import("@/src/server/badges/recompute");
  await prisma.badge.deleteMany({ where: { code: { in: data.created } } });
  for (const { levels, params, id, ...badge } of data.badges) {
    await prisma.$transaction([
      prisma.badge.update({ where: { id }, data: { ...badge, params: params ?? undefined } }),
      prisma.badgeLevel.deleteMany({ where: { badgeId: id } }),
      prisma.badgeLevel.createMany({ data: levels.map((l) => ({ ...l, badgeId: id })) }),
    ]);
  }
  for (const { id } of await people()) await recomputeUserBadges(id, { timeoutMs: FAR_DB_TIMEOUT_MS });
  // El recálculo fecha hoy lo que cambió de rango: donde quedó el de antes, vuelve su fecha.
  for (const d of data.dates) {
    await prisma.userBadge.updateMany({ where: { userId: d.userId, badgeId: d.badgeId, level: d.level }, data: { achievedAt: d.achievedAt } });
  }
  log(`  ${data.created.length} insignias borradas, ${data.badges.length} como estaban.`);
}

export const badgeRanks: DataScript<BadgeRanksPlan, BadgeRanksRevert> = {
  name: "badge-ranks",
  plan: planBadgeRanks,
  print: printBadgeRanks,
  apply: applyBadgeRanks,
  revert: revertBadgeRanks,
};
runIfMain(badgeRanks);
