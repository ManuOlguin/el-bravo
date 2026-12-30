import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { blindSeason, NOW, TZ } from "@/tests/setup/blind-season";
import { zonedToUtc } from "@/src/lib/time";
import { finalizeSeason } from "@/src/server/scoring/recompute";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));

import { computeAwardLeaders, getAwardLeaders } from "./award-leaders";

beforeEach(async () => resetDb());

describe("computeAwardLeaders", () => {
  it("coincide con quien ganaría si se cerrara en este momento", async () => {
    const { users, gym, season } = await blindSeason("all");
    const types = ["most_days", "longest_session", "monday", "perfect_attendance", "ghost"];
    await prisma.seasonAward.createMany({ data: types.map((awardType) => ({ seasonId: season.id, awardType, bonusPoints: 0 })) });
    for (const [who, date, minutes] of [["fede", "2026-11-02", 90], ["fede", "2026-11-04", 45], ["nacho", "2026-11-09", 45]] as const) {
      await prisma.activity.create({ data: { userId: users[who].id, activityCategoryId: gym.id, startedAt: zonedToUtc(date, "18:00", TZ), durationMinutes: minutes } });
    }
    const live = await computeAwardLeaders(season.id, NOW);
    expect(live.map((l) => l.awardType).sort()).toEqual(["longest_session", "monday", "most_days"]);
    await finalizeSeason(season.id, { publish: false, now: NOW });
    const winners = await prisma.seasonAward.findMany({ where: { seasonId: season.id }, include: { winners: true } });
    for (const l of live) {
      const w = winners.find((a) => a.awardType === l.awardType)!.winners;
      expect(w.map((x) => x.userId).sort(), l.awardType).toEqual([...l.userIds].sort());
      expect(w[0].value).toBe(l.value);
    }
  });

  it("solo salen con todo a la vista, prendidos y en juego", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    try {
      for (const mode of ["all", "chase", "hidden"] as const) {
        await resetDb();
        const { users, gym, season } = await blindSeason(mode);
        await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "most_days", bonusPoints: 0 } });
        await prisma.activity.create({ data: { userId: users.flor.id, activityCategoryId: gym.id, startedAt: zonedToUtc("2026-11-04", "18:00", TZ), durationMinutes: 45 } });
        await prisma.season.update({ where: { id: season.id }, data: { showAwards: true, showAwardLeaders: true } });
        expect((await getAwardLeaders(season.id)).length, mode).toBe(mode === "all" ? 1 : 0);
        await prisma.season.update({ where: { id: season.id }, data: { showAwardLeaders: false } });
        expect(await getAwardLeaders(season.id), mode).toEqual([]);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
