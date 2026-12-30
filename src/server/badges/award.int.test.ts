import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/notifications/push", () => ({ dispatchPush: vi.fn() }));

import { seedBadges } from "@/prisma/seed/badges";
import { copyRoutine, deleteRoutine } from "@/src/server/routines/service";
import { toggleReaction } from "@/src/server/social/reactions";
import { awardBadges, awardRecentSeasonBadges } from "./award";
import { getUserBadges, recomputeUserBadges } from "./index";

const user = (name: string) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", name } });
const progress = async (userId: string, code: string) => {
  const row = await prisma.userBadge.findFirst({ where: { userId, badge: { code } } });
  return row && [row.level, row.progress];
};
const told = async () => (await prisma.notification.findMany({ where: { type: "badge_level_up" }, include: { recipient: true } })).map((n) => `${n.recipient.name}:${(n.data as { code: string }).code}`).sort();

beforeEach(async () => {
  await resetDb();
  await seedBadges(prisma);
});

describe("reacciones", () => {
  it("La Hinchada cuenta entrenamientos, El Aplaudido reacciones; la propia no suma y el Bronce avisa una sola vez", async () => {
    const [ana, beto, caro] = [await user("ana"), await user("beto"), await user("caro")];
    await prisma.follow.createMany({ data: [{ followerId: beto.id, followingId: ana.id }, { followerId: caro.id, followingId: beto.id }] });
    const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
    const acts = [];
    for (let i = 0; i < 10; i++) acts.push(await prisma.activity.create({ data: { userId: ana.id, activityCategoryId: cat.id, startedAt: new Date(), durationMinutes: 30 } }));
    await recomputeUserBadges(ana.id);

    await toggleReaction(ana.id, acts[0].id, "💪");
    await toggleReaction(beto.id, acts[0].id, "💪");
    await toggleReaction(beto.id, acts[0].id, "🔥");
    expect(await progress(beto.id, "LA_HINCHADA")).toEqual([0, 1]);
    expect(await progress(ana.id, "EL_APLAUDIDO")).toEqual([0, 2]);
    expect(await progress(ana.id, "LA_HINCHADA")).toEqual([0, 0]);

    for (const a of acts.slice(1)) await toggleReaction(beto.id, a.id, "💪");
    expect(await progress(beto.id, "LA_HINCHADA")).toEqual([1, 10]);
    const once = ["ana:EL_APLAUDIDO", "beto:EL_APLAUDIDO", "beto:LA_HINCHADA", "caro:LA_HINCHADA"];
    expect(await told()).toEqual(once);

    await toggleReaction(beto.id, acts[9].id, "💪");
    expect(await progress(beto.id, "LA_HINCHADA")).toEqual([0, 9]);
    await toggleReaction(beto.id, acts[9].id, "💪");
    expect(await told()).toEqual(once);
  });
});

it("El Profe: la copia de otro suma una vez por persona, y borrarla no la resta", async () => {
  const [ana, beto] = [await user("ana"), await user("beto")];
  const routine = await prisma.routine.create({ data: { userId: ana.id, name: "Empuje", visibility: "public" } });
  await copyRoutine(ana.id, routine.id);
  const { routineId } = await copyRoutine(beto.id, routine.id);
  await copyRoutine(beto.id, routineId); // duplica la suya
  expect(await progress(ana.id, "EL_PROFE")).toEqual([1, 1]);
  await prisma.routine.deleteMany({ where: { userId: beto.id, id: { not: routineId } } });
  await deleteRoutine(beto.id, routineId);
  await recomputeUserBadges(ana.id);
  expect(await progress(ana.id, "EL_PROFE")).toEqual([1, 1]);
});

describe("temporadas", () => {
  async function season(people: { id: string }[], o: { published?: boolean } = {}) {
    const group = await prisma.group.create({ data: { name: "G", timezone: "America/Argentina/Buenos_Aires", createdBy: people[0].id } });
    const closed = new Date();
    return prisma.season.create({
      data: {
        groupId: group.id, name: "T", startDate: new Date("2026-10-01"), endDate: new Date("2026-10-31"), finalizedAt: closed, resultsPublishedAt: o.published === false ? null : closed,
        standings: { create: people.map((p, i) => ({ userId: p.id, rank: i + 1, points: 100 - i, daysTrained: 3, activities: 3, minutes: 90, weeksGoalMet: 1, currentStreak: 1, bestStreak: 1 })) },
        awards: { create: [{ awardType: "most_days", winners: { create: [{ userId: people[0].id, value: 3 }] } }, { awardType: "ghost", winners: { create: [{ userId: people[3]?.id ?? people[0].id, value: 1 }] } }] },
      },
    });
  }

  it("con los resultados publicados suma a todos; antes, a nadie", async () => {
    const people = [await user("a"), await user("b"), await user("c"), await user("d")];
    const s = await season(people, { published: false });
    expect(await awardRecentSeasonBadges()).toEqual([]);
    await awardBadges(people[0].id, "seasons");
    expect(await progress(people[0].id, "CAMPEON")).toEqual([0, 0]);

    await prisma.season.update({ where: { id: s.id }, data: { resultsPublishedAt: new Date() } });
    expect(await awardRecentSeasonBadges()).toEqual([s.id]);
    const of = async (i: number) => Promise.all(["DE_LA_CASA", "AL_PODIO", "CAMPEON", "VITRINA_LLENA"].map(async (c) => (await progress(people[i].id, c))![1]));
    expect(await of(0)).toEqual([1, 1, 1, 1]);
    expect(await of(2)).toEqual([1, 1, 0, 0]);
    expect(await of(3)).toEqual([1, 0, 0, 0]); // El Fantasma no suma
    const champion = (await getUserBadges(people[0].id, { withDates: true })).find((b) => b.code === "CAMPEON")!;
    expect(champion.levels![0].achievedAt).toEqual((await prisma.season.findUniqueOrThrow({ where: { id: s.id } })).finalizedAt);

    const before = await told();
    await awardRecentSeasonBadges();
    expect(await told()).toEqual(before);
  });

  it("al reabrirla se pierden", async () => {
    const people = [await user("a"), await user("b")];
    const s = await season(people);
    await awardRecentSeasonBadges();
    expect(await progress(people[0].id, "CAMPEON")).toEqual([1, 1]);
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: null, resultsPublishedAt: null } });
    await awardBadges(people[0].id, "seasons");
    expect(await progress(people[0].id, "CAMPEON")).toEqual([0, 0]);
  });
});
