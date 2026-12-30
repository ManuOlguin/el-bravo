import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { getActivityPoints, getInactiveStandings, getSeasonStandings } from "./queries";

const TZ = "America/Argentina/Buenos_Aires";
const zero = { daysTrained: 1, activities: 1, minutes: 45, weeksGoalMet: 0, currentStreak: 0, bestStreak: 0 };

describe("tabla de la temporada", () => {
  beforeEach(resetDb);

  async function seed() {
    const mk = (name: string) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", name } });
    const [uno, dos, ido, trampa] = [await mk("Uno"), await mk("Dos"), await mk("Ido"), await mk("Trampa")];
    const g = await prisma.group.create({ data: { name: "G", timezone: TZ } });
    const s = await prisma.season.create({
      data: {
        groupId: g.id, name: "S", startDate: localDateToDbDate("2026-09-07"), endDate: localDateToDbDate("2026-09-27"),
        members: { create: [{ userId: uno.id }, { userId: dos.id }, { userId: ido.id, leftAt: new Date() }, { userId: trampa.id, leftAt: new Date(), disqualifiedAt: new Date() }] },
      },
    });
    await prisma.seasonStanding.createMany({
      data: [
        { seasonId: s.id, userId: trampa.id, rank: 3, points: 0, state: "disqualified", ...zero },
        { seasonId: s.id, userId: ido.id, rank: 3, points: 89, state: "left", ...zero },
        { seasonId: s.id, userId: dos.id, rank: 2, points: 23, state: "active", ...zero },
        { seasonId: s.id, userId: uno.id, rank: 1, points: 46, state: "active", ...zero },
      ],
    });
    return { s, uno, trampa };
  }

  it("getSeasonStandings trae solo a quienes compiten; los demás van aparte, 'Se fue' primero", async () => {
    const { s } = await seed();
    expect((await getSeasonStandings(s.id)).map((r) => [r.name, r.rank, r.points, r.state])).toEqual([["Uno", 1, 46, "active"], ["Dos", 2, 23, "active"]]);
    expect((await getInactiveStandings(s.id)).map((r) => [r.name, r.points, r.state])).toEqual([["Ido", 89, "left"], ["Trampa", 0, "disqualified"]]);
  });

  it("los entrenamientos de un descalificado no muestran puntos de esa temporada", async () => {
    const { s, uno, trampa } = await seed();
    const gym = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gym" } });
    const mk = async (userId: string) => {
      const a = await prisma.activity.create({ data: { userId, activityCategoryId: gym.id, startedAt: zonedToUtc("2026-09-07", "18:00", TZ), durationMinutes: 45 } });
      await prisma.scoreEntry.create({ data: { seasonId: s.id, userId, activityId: a.id, kind: "workout", points: 23 } });
      return a.id;
    };
    const [a, b] = [await mk(uno.id), await mk(trampa.id)];
    const points = await getActivityPoints([a, b]);
    expect(points.get(a)).toEqual([{ seasonId: s.id, points: 23, reason: null }]);
    expect(points.has(b)).toBe(false);
  });
});
