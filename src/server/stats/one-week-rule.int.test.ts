import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { getWorkoutCelebration } from "@/src/features/workout/server/celebration";
import { recomputeUserBadges } from "@/src/server/badges";
import { getFriendsFeed } from "@/src/server/social/feed";
import { getUserStats } from "./getUserStats";

const TZ = "America/Argentina/Buenos_Aires";

/** A4: quien entrena dos veces en un día, antes y después del corte, en todos los lugares que cuentan la semana. */
describe("una sola cuenta de la semana", () => {
  let userId: string;
  let ids: string[];

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(zonedToUtc("2026-11-04", "20:00", TZ)); // miércoles
    await resetDb();
    const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
    await prisma.badge.create({ data: { code: "IMPARABLE", name: "Imparable", description: "", metric: "best_goal_streak", levels: { create: [{ level: 1, threshold: 2 }] } } });
    userId = (await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "Ana", timezone: TZ, weeklyGoal: 2 } })).id;
    ids = [];
    // Doble turno el miércoles de la semana pasada y el de esta. Objetivo: 2.
    for (const date of ["2026-10-28", "2026-11-04"]) {
      for (const time of ["08:00", "19:00"]) {
        ids.push((await prisma.activity.create({ data: { userId, activityCategoryId: cat.id, startedAt: zonedToUtc(date, time, TZ), durationMinutes: 30 } })).id);
      }
    }
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  /** Inicio, Stats y el perfil salen de `getUserStats`; los demás hacen su propia lectura. */
  async function everywhere() {
    const stats = await getUserStats(userId);
    await recomputeUserBadges(userId);
    const badge = await prisma.userBadge.findFirstOrThrow({ where: { userId } });
    const { week } = await getWorkoutCelebration(userId, ids[3], []);
    const feed = await getFriendsFeed(userId, {});
    return {
      done: stats.thisWeek.done,
      wall: stats.goalProgress.map((w) => w.done + w.extra),
      streak: stats.currentStreakWeeks,
      badge: [badge.progress, badge.level],
      celebration: [week!.done, week!.justMet],
      cards: ids.map((id) => feed.items.find((i) => i.activityId === id)!.metWeek),
      workouts: stats.totals.workouts,
    };
  }

  const byWorkouts = { done: 2, wall: [2, 2], streak: 2, badge: [2, 1], celebration: [2, true], cards: [false, true, false, true], workouts: 4 };

  it("antes: cuentan los entrenamientos, y dos en un día cumplen", async () => {
    expect(await everywhere()).toEqual(byWorkouts);
  });

  it("con el corte en el lunes que viene, el día de la publicación no cambia nada", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-09");
    expect(await everywhere()).toEqual(byWorkouts);
  });

  it("después: dos en un día son un día, y la semana ganada antes del corte se conserva", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    expect(await everywhere()).toEqual({ done: 1, wall: [2, 1], streak: 1, badge: [1, 0], celebration: [1, false], cards: [false, true, false, false], workouts: 4 });
  });

  /**
   * Por qué la constante no se mueve una vez que su lunes pasó. Con el corte del 2/11, la semana del 26/10 se ganó con
   * dos entrenamientos en un día, y "Imparable" llegó a nivel 1. Si después alguien lo corre a un lunes anterior, esa
   * semana cerrada se vuelve a contar en días: deja de estar cumplida, y la racha y la insignia ya ganadas se pierden.
   */
  it("correr el corte a un lunes pasado quita lo ya ganado: por eso no se cambia", async () => {
    await prisma.activity.create({
      data: { userId, activityCategoryId: (await prisma.activityCategory.findFirstOrThrow()).id, startedAt: zonedToUtc("2026-11-03", "19:00", TZ), durationMinutes: 30 },
    });
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    expect(await everywhere()).toMatchObject({ done: 2, wall: [2, 2], streak: 2, badge: [2, 1] });
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-10-26");
    expect(await everywhere()).toMatchObject({ done: 2, wall: [1, 2], streak: 1, badge: [1, 0] });
  });
});
