import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { GOAL_EPOCH, getGoalHistory } from "@/src/server/stats/goal";
import { applyGoals, planGoals, revertGoals, type GoalsPlan } from "./seed-weekly-goals";

const user = (name: string, weeklyGoal: number) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", weeklyGoal } });
const rows = () => prisma.userWeeklyGoal.findMany({ orderBy: [{ goal: "asc" }], select: { userId: true, effectiveFrom: true, goal: true } });
const run = async () => {
  let saved: GoalsPlan = { create: [], update: [] };
  await applyGoals(await planGoals(), (x) => (saved = x));
  return saved;
};

describe("seed-weekly-goals", () => {
  beforeEach(resetDb);

  it("una fila por persona con su objetivo de hoy; se puede deshacer", async () => {
    const [a, b] = [await user("a", 3), await user("b", 5)];
    const history = await getGoalHistory(b.id);
    await planGoals();
    expect(await rows()).toEqual([]); // simular no escribe

    const saved = await run();
    expect(await rows()).toEqual([{ userId: a.id, effectiveFrom: GOAL_EPOCH, goal: 3 }, { userId: b.id, effectiveFrom: GOAL_EPOCH, goal: 5 }]);
    expect(await getGoalHistory(b.id)).toEqual(history); // el objetivo que se usa es el mismo antes y después
    expect(await planGoals()).toEqual({ create: [], update: [] });

    await revertGoals(saved, () => {});
    expect(await rows()).toEqual([]);
  });

  it("la segunda pasada suma cuentas nuevas y sigue a quien cambió el objetivo con el código viejo", async () => {
    const a = await user("a", 3);
    await run();
    await prisma.user.update({ where: { id: a.id }, data: { weeklyGoal: 4 } });
    const nuevo = await user("n", 6);
    const saved = await run();
    expect(saved).toEqual({ create: [{ userId: nuevo.id, goal: 6 }], update: [{ userId: a.id, from: 3, to: 4 }] });
    await revertGoals(saved, () => {});
    expect(await rows()).toEqual([{ userId: a.id, effectiveFrom: GOAL_EPOCH, goal: 3 }]);
  });

  it("no toca a quien ya tiene historial, ni al deshacer", async () => {
    const a = await user("a", 3);
    const saved = await run();
    await prisma.userWeeklyGoal.create({ data: { userId: a.id, effectiveFrom: "2026-12-28", goal: 5 } });
    await prisma.user.update({ where: { id: a.id }, data: { weeklyGoal: 5 } });
    expect(await planGoals()).toEqual({ create: [], update: [] });
    const lines: string[] = [];
    await revertGoals(saved, (l) => lines.push(l));
    expect(lines).toEqual(["  1 con historial propio: no se tocan"]);
    expect(await rows()).toHaveLength(2);
  });
});
