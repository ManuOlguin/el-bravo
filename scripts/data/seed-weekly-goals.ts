/**
 * Historial de objetivos: una fila por persona, que vale "desde siempre", con su objetivo de hoy.
 * Los números de las semanas pasadas no cambian: hasta ahora también se calculaban con el objetivo de hoy.
 *
 *   npx tsx scripts/data/seed-weekly-goals.ts [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

export type GoalsPlan = {
  /** Personas sin ninguna fila. */
  create: { userId: string; goal: number }[];
  /** Su única fila es la de este script y después cambió el objetivo con el código viejo, que no guarda historial. */
  update: { userId: string; from: number; to: number }[];
};

export async function planGoals(): Promise<GoalsPlan> {
  const { prisma } = await import("@/src/lib/db");
  const { GOAL_EPOCH } = await import("@/src/server/stats/goal");
  const users = await prisma.user.findMany({
    orderBy: { id: "asc" },
    select: { id: true, weeklyGoal: true, weeklyGoals: { select: { effectiveFrom: true, goal: true } } },
  });
  const plan: GoalsPlan = { create: [], update: [] };
  for (const u of users) {
    const [first, ...rest] = u.weeklyGoals;
    if (!first) plan.create.push({ userId: u.id, goal: u.weeklyGoal });
    else if (!rest.length && first.effectiveFrom === GOAL_EPOCH && first.goal !== u.weeklyGoal) {
      plan.update.push({ userId: u.id, from: first.goal, to: u.weeklyGoal });
    }
  }
  return plan;
}

export function printGoals(plan: GoalsPlan, log: Log) {
  log(`Personas que reciben su primera fila: ${plan.create.length}`);
  const byGoal = new Map<number, number>();
  for (const c of plan.create) byGoal.set(c.goal, (byGoal.get(c.goal) ?? 0) + 1);
  for (const [goal, n] of [...byGoal].sort((a, b) => a[0] - b[0])) log(`  objetivo ${goal}: ${n}`);
  log(`Personas que cambiaron su objetivo desde la pasada anterior: ${plan.update.length}`);
  for (const u of plan.update) log(`  ${u.userId}: ${u.from} → ${u.to}`);
}

export async function applyGoals(plan: GoalsPlan, save: SaveRevert<GoalsPlan>): Promise<void> {
  if (!plan.create.length && !plan.update.length) return;
  save(plan);
  const { prisma } = await import("@/src/lib/db");
  const { GOAL_EPOCH } = await import("@/src/server/stats/goal");
  await prisma.userWeeklyGoal.createMany({ data: plan.create.map((c) => ({ ...c, effectiveFrom: GOAL_EPOCH })), skipDuplicates: true });
  for (const u of plan.update) {
    await prisma.userWeeklyGoal.updateMany({ where: { userId: u.userId, effectiveFrom: GOAL_EPOCH, goal: u.from }, data: { goal: u.to } });
  }
}

export async function revertGoals(plan: GoalsPlan, log: Log): Promise<void> {
  const { prisma } = await import("@/src/lib/db");
  const { GOAL_EPOCH } = await import("@/src/server/stats/goal");
  // Quien ya tiene historial propio necesita su primera fila: borrarla cambiaría sus semanas viejas.
  const withHistory = new Set(
    (await prisma.userWeeklyGoal.findMany({ where: { effectiveFrom: { not: GOAL_EPOCH } }, select: { userId: true } })).map((r) => r.userId)
  );
  const kept = [...plan.create, ...plan.update].filter((x) => withHistory.has(x.userId));
  if (kept.length) log(`  ${kept.length} con historial propio: no se tocan`);
  const ids = plan.create.map((c) => c.userId).filter((id) => !withHistory.has(id));
  await prisma.userWeeklyGoal.deleteMany({ where: { effectiveFrom: GOAL_EPOCH, userId: { in: ids } } });
  for (const u of plan.update) {
    if (!withHistory.has(u.userId)) {
      await prisma.userWeeklyGoal.updateMany({ where: { userId: u.userId, effectiveFrom: GOAL_EPOCH, goal: u.to }, data: { goal: u.from } });
    }
  }
}

export const seedWeeklyGoals: DataScript<GoalsPlan, GoalsPlan> = {
  name: "seed-weekly-goals",
  plan: planGoals,
  print: printGoals,
  apply: applyGoals,
  revert: revertGoals,
};
runIfMain(seedWeeklyGoals);
