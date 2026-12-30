import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { DEFAULT_TZ, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { getWorkoutCelebration } from "./celebration";

describe("la semana en el festejo", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(zonedToUtc("2026-11-04", "20:00", DEFAULT_TZ)); // miércoles
    await resetDb();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  async function weekOf(...times: [date: string, time: string][]) {
    const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", weeklyGoal: 2 } });
    const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
    const ids: string[] = [];
    for (const [date, time] of times) {
      const a = await prisma.activity.create({ data: { userId: user.id, activityCategoryId: cat.id, startedAt: zonedToUtc(date, time, DEFAULT_TZ), durationMinutes: 30 } });
      ids.push(a.id);
    }
    return (await getWorkoutCelebration(user.id, ids[ids.length - 1], [])).week;
  }

  it("contando días, la semana se festeja con el día que la completa", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    expect(await weekOf(["2026-11-02", "18:00"], ["2026-11-04", "08:00"])).toMatchObject({ done: 2, goal: 2, countsDays: true, justMet: true });
  });

  it("un segundo entrenamiento el mismo día no la festeja otra vez", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    expect(await weekOf(["2026-11-02", "18:00"], ["2026-11-04", "08:00"], ["2026-11-04", "19:00"])).toMatchObject({ done: 2, counted: false, justMet: false });
  });

  it("antes del corte cuenta entrenamientos, como siempre", async () => {
    expect(await weekOf(["2026-11-04", "08:00"], ["2026-11-04", "19:00"])).toMatchObject({ done: 2, countsDays: false, justMet: true });
  });
});
