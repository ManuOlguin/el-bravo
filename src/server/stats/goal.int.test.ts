import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { getGoalHistory, getGoalState, goalForWeek, setWeeklyGoal } from "./goal";

// Miércoles 4/11/2026, 12:00 en Buenos Aires. Lunes de esa semana: 2/11.
const NOW = new Date("2026-11-04T15:00:00Z");
const THIS = "2026-11-02";
const NEXT = "2026-11-09";

const makeUser = (weeklyGoal = 3) =>
  prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A", weeklyGoal } });
const rows = (userId: string) =>
  prisma.userWeeklyGoal.findMany({ where: { userId }, orderBy: { effectiveFrom: "asc" }, select: { effectiveFrom: true, goal: true } });

describe("getGoalHistory", () => {
  beforeEach(resetDb);

  it("las filas de la persona, de la más vieja a la más nueva", async () => {
    const u = await prisma.user.create({
      data: { email: "a@x.com", passwordHash: "x", weeklyGoal: 5, weeklyGoals: { create: [{ effectiveFrom: "2026-12-28", goal: 5 }, { effectiveFrom: "1970-01-05", goal: 3 }] } },
    });
    expect(await getGoalHistory(u.id)).toEqual([{ effectiveFrom: "1970-01-05", goal: 3 }, { effectiveFrom: "2026-12-28", goal: 5 }]);
  });

  it("sin filas, usa el objetivo guardado en la persona", async () => {
    const u = await prisma.user.create({ data: { email: "a@x.com", passwordHash: "x", weeklyGoal: 4 } });
    expect(await getGoalHistory(u.id)).toEqual([{ effectiveFrom: "1970-01-05", goal: 4 }]);
  });

  it("persona inexistente: vacío", async () => expect(await getGoalHistory("nadie")).toEqual([]));
});

describe("setWeeklyGoal", () => {
  beforeEach(resetDb);

  it("en una cuenta sin historial la primera elección vale enseguida y no reescribe el pasado", async () => {
    const u = await makeUser(3);
    expect(await setWeeklyGoal(u.id, 5, NOW)).toEqual({ current: 5, pending: null, appliesNow: true });
    const h = await getGoalHistory(u.id);
    expect(goalForWeek(h, THIS)).toBe(5);
    expect(goalForWeek(h, "2026-10-26")).toBe(3);
  });

  it("con historial vale desde el lunes, y cambiarlo dos veces en la semana pisa la misma fila", async () => {
    const u = await makeUser(3);
    await prisma.userWeeklyGoal.create({ data: { userId: u.id, effectiveFrom: "1970-01-05", goal: 3 } });
    expect(await setWeeklyGoal(u.id, 4, NOW)).toEqual({ current: 3, pending: 4, appliesNow: false });
    expect(await setWeeklyGoal(u.id, 5, NOW)).toEqual({ current: 3, pending: 5, appliesNow: false });
    expect(await rows(u.id)).toEqual([{ effectiveFrom: "1970-01-05", goal: 3 }, { effectiveFrom: NEXT, goal: 5 }]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).weeklyGoal).toBe(5);
  });

  it("volver al valor de esta semana borra el pendiente", async () => {
    const u = await makeUser(3);
    await prisma.userWeeklyGoal.create({ data: { userId: u.id, effectiveFrom: "1970-01-05", goal: 3 } });
    await setWeeklyGoal(u.id, 4, NOW);
    expect(await setWeeklyGoal(u.id, 3, NOW)).toEqual({ current: 3, pending: null, appliesNow: false });
    expect(await rows(u.id)).toEqual([{ effectiveFrom: "1970-01-05", goal: 3 }]);
  });

  it("elegir lo mismo sin historial no escribe filas", async () => {
    const u = await makeUser(3);
    await setWeeklyGoal(u.id, 3, NOW);
    expect(await rows(u.id)).toEqual([]);
    expect(await getGoalState(u.id, NOW)).toEqual({ current: 3, pending: null, firstChoice: true });
  });

  it("dos cambios a la vez dejan una sola fila pendiente", async () => {
    const u = await makeUser(3);
    await prisma.userWeeklyGoal.create({ data: { userId: u.id, effectiveFrom: "1970-01-05", goal: 3 } });
    await Promise.all([setWeeklyGoal(u.id, 4, NOW), setWeeklyGoal(u.id, 6, NOW)]);
    expect(await rows(u.id)).toHaveLength(2);
  });

  it("el lunes siguiente el pendiente pasa a ser el vigente", async () => {
    const u = await makeUser(3);
    await prisma.userWeeklyGoal.create({ data: { userId: u.id, effectiveFrom: "1970-01-05", goal: 3 } });
    await setWeeklyGoal(u.id, 4, NOW);
    expect(await getGoalState(u.id, new Date("2026-11-09T15:00:00Z"))).toEqual({ current: 4, pending: null, firstChoice: false });
  });
});
