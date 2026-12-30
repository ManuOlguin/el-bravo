/**
 * Con el código anterior, una temporada `manual` solo la cierra un admin a mano: alguien hizo algo, así que no se
 * publica sola nunca. Falta anotarlo: `resultsOpenedAt` es nuevo. Se pone el momento del cierre, sin decir quién.
 *
 * Con el código nuevo el cron también cierra las `manual`, y esas sí tienen que publicarse solas si nadie las abre. Por eso
 * hay que decir hasta cuándo: `--before` es el momento del deploy, y las que se cerraron después no se tocan.
 *
 *   npx tsx scripts/data/mark-touched-seasons.ts --before <fecha ISO> [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

/** `closedAt` en ISO: va y vuelve del archivo para deshacer. */
export type TouchedSeason = { seasonId: string; label: string; closedAt: string };

export type TouchedPlan = { before: Date; touch: TouchedSeason[]; leave: (TouchedSeason & { why: string })[] };

export async function planTouched({ before }: { before?: Date }): Promise<TouchedPlan> {
  if (!before) throw new Error("Falta --before <fecha ISO>.");
  const { prisma } = await import("@/src/lib/db");
  const seasons = await prisma.season.findMany({
    where: { finalizedAt: { not: null }, resultsPublishedAt: null },
    orderBy: [{ finalizedAt: "asc" }, { name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, finalizedAt: true, resultsReveal: true, resultsOpenedAt: true, group: { select: { name: true } } },
  });
  const plan: TouchedPlan = { before, touch: [], leave: [] };
  for (const s of seasons) {
    const season = { seasonId: s.id, label: `${s.group.name} · ${s.name}`, closedAt: s.finalizedAt!.toISOString() };
    if (s.resultsReveal === "auto") plan.leave.push({ ...season, why: "se publica sola" });
    else if (s.resultsOpenedAt) plan.leave.push({ ...season, why: "un admin ya la abrió o ya está marcada" });
    else if (s.finalizedAt! >= before) plan.leave.push({ ...season, why: "se cerró después de esa fecha" });
    else plan.touch.push(season);
  }
  return plan;
}

export function printTouched({ before, touch, leave }: TouchedPlan, log: Log) {
  const line = (s: TouchedSeason) => `  ${s.label} (${s.seasonId}), cerrada el ${s.closedAt}`;
  log(`Cerradas antes del ${before.toISOString()}.`);
  log(touch.length ? `Marca ${touch.length}:` : "No marca ninguna.");
  for (const s of touch) log(line(s));
  if (leave.length) log(`Deja como están ${leave.length}, cerradas y sin publicar:`);
  for (const s of leave) log(`${line(s)}: ${s.why}`);
}

export async function applyTouched({ touch: plan }: TouchedPlan, save: SaveRevert<TouchedSeason[]>): Promise<void> {
  if (!plan.length) return;
  save(plan);
  const { prisma } = await import("@/src/lib/db");
  for (const s of plan) {
    const closedAt = new Date(s.closedAt);
    // Si alguien la reabrió, la publicó o la abrió desde que se armó el plan, no se pisa.
    await prisma.season.updateMany({
      where: { id: s.seasonId, resultsReveal: "manual", finalizedAt: closedAt, resultsPublishedAt: null, resultsOpenedAt: null },
      data: { resultsOpenedAt: closedAt },
    });
  }
}

export async function revertTouched(plan: TouchedSeason[], log: Log): Promise<void> {
  const { prisma } = await import("@/src/lib/db");
  for (const s of plan) {
    const closedAt = new Date(s.closedAt);
    const { count } = await prisma.season.updateMany({
      where: { id: s.seasonId, finalizedAt: closedAt, resultsPublishedAt: null, resultsOpenedAt: closedAt, resultsOpenedById: null },
      data: { resultsOpenedAt: null },
    });
    if (!count) log(`  ${s.label}: cambió después, no se toca`);
  }
}

export const markTouchedSeasons: DataScript<TouchedPlan, TouchedSeason[]> = {
  name: "mark-touched-seasons",
  needsBefore: true,
  plan: planTouched,
  print: printTouched,
  apply: applyTouched,
  revert: revertTouched,
};
runIfMain(markTouchedSeasons);
