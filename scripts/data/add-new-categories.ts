/**
 * Prende Fútbol y "Otra", y las suma con peso 1 a las temporadas sin terminar que tienen los 19 tipos
 * prendidos. En las demás decide el admin. Se corre DESPUÉS del deploy: el código viejo no sabe pedir
 * el nombre de "Otra".
 *
 *   npx tsx scripts/data/add-new-categories.ts [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import { randomBytes } from "node:crypto";
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

export const NEW_SLUGS = ["football", "other"] as const;
/** Los tipos que había antes. "Todos prendidos" quiere decir estos 19 con peso mayor que cero. */
export const ORIGINAL_SLUGS = [
  "strength", "running", "trail_running", "cycling", "indoor_cycling", "swimming", "walking_trekking", "yoga_pilates", "hiit_functional", "rowing",
  "climbing", "martial_arts", "dance", "elliptical", "ski_snowboard", "water_sports", "calisthenics", "crossfit", "skating",
] as const;

export type CategoriesPlan = {
  activate: { id: string; name: string }[];
  enroll: { seasonId: string; season: string; group: string; rows: { id: string; categoryId: string; name: string }[] }[];
  /** Temporadas con una selección propia: `on` de 19 tipos prendidos. */
  skipped: { seasonId: string; season: string; group: string; on: number }[];
  /** Terminadas sin cerrar: el admin quizás ya vio ese resultado. */
  ended: { seasonId: string; season: string; group: string }[];
};

export async function planCategories(opts: { now?: Date } = {}): Promise<CategoriesPlan> {
  const { prisma } = await import("@/src/lib/db");
  const { statusOfDbSeason } = await import("@/src/server/seasons/lifecycle");
  const fresh = await prisma.activityCategory.findMany({ where: { slug: { in: [...NEW_SLUGS] } }, orderBy: { sortOrder: "asc" } });
  if (fresh.length !== NEW_SLUGS.length) throw new Error("Faltan las categorías nuevas: corré antes `npx prisma migrate deploy`.");
  const original = await prisma.activityCategory.findMany({ where: { slug: { in: [...ORIGINAL_SLUGS] } }, select: { id: true } });
  if (original.length !== ORIGINAL_SLUGS.length) throw new Error(`Se esperaban ${ORIGINAL_SLUGS.length} tipos y hay ${original.length}.`);
  const originalIds = new Set(original.map((c) => c.id));

  const seasons = await prisma.season.findMany({
    where: { finalizedAt: null },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: { id: true, name: true, startDate: true, endDate: true, finalizedAt: true, group: { select: { name: true, timezone: true } }, categories: { select: { activityCategoryId: true, weight: true } } },
  });
  const plan: CategoriesPlan = { activate: fresh.filter((c) => !c.isActive).map((c) => ({ id: c.id, name: c.name })), enroll: [], skipped: [], ended: [] };
  for (const s of seasons) {
    const has = new Set(s.categories.map((c) => c.activityCategoryId));
    const missing = fresh.filter((c) => !has.has(c.id));
    if (!missing.length) continue;
    const base = { seasonId: s.id, season: s.name, group: s.group.name };
    if (statusOfDbSeason(s, opts.now) === "ended") {
      plan.ended.push(base);
      continue;
    }
    const on = s.categories.filter((c) => originalIds.has(c.activityCategoryId) && Number(c.weight) > 0).length;
    if (on < ORIGINAL_SLUGS.length) plan.skipped.push({ ...base, on });
    else plan.enroll.push({ ...base, rows: missing.map((c) => ({ id: `scr${randomBytes(11).toString("hex")}`, categoryId: c.id, name: c.name })) });
  }
  return plan;
}

export function printCategories(plan: CategoriesPlan, log: Log) {
  log(`Tipos que se prenden: ${plan.activate.map((c) => c.name).join(", ") || "ninguno"}`);
  log(`Temporadas que los suman con peso 1: ${plan.enroll.length}`);
  for (const s of plan.enroll) log(`  ${s.season} · ${s.group}: ${s.rows.map((r) => r.name).join(", ")}`);
  log(`Temporadas con una selección propia, decide el admin: ${plan.skipped.length}`);
  for (const s of plan.skipped) log(`  ${s.season} · ${s.group}: ${s.on} de ${ORIGINAL_SLUGS.length} prendidos`);
  if (!plan.ended.length) return;
  log(`Terminadas sin publicar, no se tocan: ${plan.ended.length}`);
  for (const s of plan.ended) log(`  ${s.season} · ${s.group}`);
}

/** Si alguien ya cargó entrenamientos de estos tipos, sumarlos o sacarlos mueve puntos. */
async function inUse(): Promise<boolean> {
  const { prisma } = await import("@/src/lib/db");
  return (await prisma.activity.count({ where: { activityCategory: { slug: { in: [...NEW_SLUGS] } } } })) > 0;
}

export const STALE_POINTS_WARNING =
  "Ya hay entrenamientos de estos tipos: sus puntos siguen en la tabla hasta el próximo entrenamiento de alguien del grupo, que la rehace con el código publicado.";

export async function applyCategories(plan: CategoriesPlan, save: SaveRevert<CategoriesPlan>): Promise<void> {
  if (!plan.activate.length && !plan.enroll.length) return;
  save(plan);
  const { prisma } = await import("@/src/lib/db");
  // Primero las temporadas y recién después se prenden: nadie llega a cargar un tipo que todavía no suma.
  await prisma.seasonCategory.createMany({
    data: plan.enroll.flatMap((s) => s.rows.map((r) => ({ id: r.id, seasonId: s.seasonId, activityCategoryId: r.categoryId, weight: 1 }))),
    skipDuplicates: true,
  });
  await prisma.activityCategory.updateMany({ where: { id: { in: plan.activate.map((c) => c.id) } }, data: { isActive: true } });
  if (!(await inUse())) return;
  const { recomputeSeason } = await import("@/src/server/scoring/recompute");
  for (const s of plan.enroll) await recomputeSeason(s.seasonId);
}

/** No recalcula: este script usa el recálculo nuevo, que da de alta a todo el grupo aunque el código publicado sea el anterior. */
export async function revertCategories(plan: CategoriesPlan, log: Log): Promise<void> {
  const { prisma } = await import("@/src/lib/db");
  await prisma.activityCategory.updateMany({ where: { id: { in: plan.activate.map((c) => c.id) } }, data: { isActive: false } });
  const open = new Set(
    (await prisma.season.findMany({ where: { id: { in: plan.enroll.map((s) => s.seasonId) }, finalizedAt: null }, select: { id: true } })).map((s) => s.id)
  );
  for (const s of plan.enroll) if (!open.has(s.seasonId)) log(`  ${s.season}: ya se cerró, no se toca`);
  const seasons = plan.enroll.filter((s) => open.has(s.seasonId));
  await prisma.seasonCategory.deleteMany({ where: { id: { in: seasons.flatMap((s) => s.rows.map((r) => r.id)) } } });
  if (seasons.length && (await inUse())) log(STALE_POINTS_WARNING);
}

export const addNewCategories: DataScript<CategoriesPlan, CategoriesPlan> = {
  name: "add-new-categories",
  plan: () => planCategories(),
  print: printCategories,
  apply: applyCategories,
  revert: revertCategories,
};
runIfMain(addNewCategories);
