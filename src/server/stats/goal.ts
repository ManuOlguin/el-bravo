// Sin "server-only" a propósito: lo importan los scripts con tsx.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { addWeeks, weekKeyOf } from "@/src/lib/time";
import { fallbackHistory, goalForWeek, type GoalHistory } from "./goal-history";

export { fallbackHistory, GOAL_EPOCH, goalForWeek, type GoalHistory } from "./goal-history";

/** `firstChoice`: todavía no hay historial, así que lo que elija vale esta semana. */
export type GoalState = { current: number; pending: number | null; firstChoice: boolean };
export type GoalChange = { current: number; pending: number | null; appliesNow: boolean };

/**
 * Historial de objetivos, del más viejo al más nuevo. Quien todavía no tiene filas (cuenta anterior a la
 * carga) recibe una sola, con su `User.weeklyGoal`: así nadie queda sin objetivo si falta correr el script.
 */
export async function getGoalHistory(userId: string, db: Prisma.TransactionClient = prisma): Promise<GoalHistory> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { weeklyGoal: true, weeklyGoals: { orderBy: { effectiveFrom: "asc" }, select: { effectiveFrom: true, goal: true } } },
  });
  if (!user) return [];
  return user.weeklyGoals.length ? user.weeklyGoals : fallbackHistory(user.weeklyGoal);
}

const goalUser = {
  timezone: true,
  weeklyGoal: true,
  weeklyGoals: { orderBy: { effectiveFrom: "asc" }, select: { effectiveFrom: true, goal: true } },
} satisfies Prisma.UserSelect;

/** El objetivo de esta semana y el que empieza el lunes, si eligió otro. */
export async function getGoalState(userId: string, now: Date = new Date()): Promise<GoalState> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: goalUser });
  const firstChoice = !user.weeklyGoals.length;
  const history = firstChoice ? fallbackHistory(user.weeklyGoal) : user.weeklyGoals;
  const week = weekKeyOf(now, user.timezone);
  const current = goalForWeek(history, week);
  const next = goalForWeek(history, addWeeks(week, 1));
  return { current, pending: next === current ? null : next, firstChoice };
}

/**
 * Elige un objetivo (R7). Vale desde el lunes que viene; en una cuenta sin historial, desde esta semana.
 * `User.weeklyGoal` guarda lo último que se eligió: para saber cuánto valía una semana está `goalForWeek`.
 */
export async function setWeeklyGoal(userId: string, goal: number, now: Date = new Date()): Promise<GoalChange> {
  return prisma.$transaction(async (tx) => {
    // Dos cambios a la vez se ponen en fila: queda una sola fila pendiente.
    await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: goalUser });
    const week = weekKeyOf(now, user.timezone);

    if (!user.weeklyGoals.length) {
      if (goal === user.weeklyGoal) return { current: goal, pending: null, appliesNow: false };
      await tx.userWeeklyGoal.createMany({
        data: [...fallbackHistory(user.weeklyGoal), { effectiveFrom: week, goal }].map((r) => ({ userId, ...r })),
      });
      await tx.user.update({ where: { id: userId }, data: { weeklyGoal: goal } });
      return { current: goal, pending: null, appliesNow: true };
    }

    const current = goalForWeek(user.weeklyGoals, week);
    await tx.userWeeklyGoal.deleteMany({ where: { userId, effectiveFrom: { gt: week } } });
    if (goal !== current) await tx.userWeeklyGoal.create({ data: { userId, effectiveFrom: addWeeks(week, 1), goal } });
    await tx.user.update({ where: { id: userId }, data: { weeklyGoal: goal } });
    return { current, pending: goal === current ? null : goal, appliesNow: false };
  });
}
