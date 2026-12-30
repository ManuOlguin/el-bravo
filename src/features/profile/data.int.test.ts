import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
const view = vi.hoisted(() => ({ standingsView: vi.fn() }));
vi.mock("@/src/server/seasons/visibility", () => view);

import { getAwardsWon, getGroupSizes, getMutualFollowers, getSeasonsTogether } from "./data";

const NOW = new Date("2026-12-28T15:00:00Z");
const person = (name: string, isActive = true) => prisma.user.create({ data: { email: `${name}@e.com`, passwordHash: "x", name, isActive } });
const row = (userId: string, rank: number | null, points: number | null) => ({ userId, who: { name: userId }, hasProfile: true, state: "active", rank, points, weekDays: 0, weeksMet: [], totalDays: null, stats: null });

async function groupWith(userIds: string[], inviteCode: string) {
  const group = await prisma.group.create({
    data: { name: `Grupo ${inviteCode}`, inviteCode, members: { create: userIds.map((userId) => ({ userId, role: "member" as const, status: "accepted" as const })) } },
  });
  const season = await prisma.season.create({
    data: { groupId: group.id, name: "Verano", startDate: new Date("2026-12-01T00:00:00Z"), endDate: new Date("2027-01-31T00:00:00Z") },
  });
  return { group, season };
}

describe("datos de los perfiles", () => {
  beforeEach(async () => {
    await resetDb();
    view.standingsView.mockReset();
  });

  it("getMutualFollowers: quienes siguen a esa persona y a quienes vos seguís; sin vos ni cuentas inactivas", async () => {
    const [me, flor, a, b, c, d, e] = [await person("me"), await person("flor"), await person("a"), await person("b"), await person("c", false), await person("d"), await person("e")];
    // a, b, c, d y vos siguen a Flor. Vos seguís a a, b, c y e; a d no.
    await prisma.follow.createMany({ data: [a, b, c, d, me].map((u) => ({ followerId: u.id, followingId: flor.id })) });
    await prisma.follow.createMany({ data: [a, b, c, e].map((u) => ({ followerId: me.id, followingId: u.id })) });

    const mutual = await getMutualFollowers(me.id, flor.id);
    expect(mutual.count).toBe(2);
    expect(mutual.top.map((u) => u.name).sort()).toEqual(["a", "b"]);
    expect(Object.keys(mutual.top[0]).sort()).toEqual(["id", "name", "photoUrl"]);

    // d sigue a Flor pero no sigue a nadie que la siga; en tu propio perfil no hay nada en común.
    expect(await getMutualFollowers(d.id, flor.id)).toEqual({ count: 0, top: [] });
    expect(await getMutualFollowers(me.id, me.id)).toEqual({ count: 0, top: [] });
  });

  it("getMutualFollowers trae como mucho tres, los que la siguen hace menos, y cuenta a todos", async () => {
    const [me, flor] = [await person("me"), await person("flor")];
    const others = [];
    for (const name of ["a", "b", "c", "d", "e"]) others.push(await person(name));
    for (const [i, u] of others.entries()) {
      await prisma.follow.create({ data: { followerId: u.id, followingId: flor.id, createdAt: new Date(NOW.getTime() + i * 1000) } });
      await prisma.follow.create({ data: { followerId: me.id, followingId: u.id } });
    }
    const mutual = await getMutualFollowers(me.id, flor.id);
    expect(mutual.count).toBe(5);
    expect(mutual.top.map((u) => u.name)).toEqual(["e", "d", "c"]);
  });

  it("getMutualFollowers: da lo mismo qué te une con esa persona; solo nombra a quien vos seguís", async () => {
    const [flor, a, b] = [await person("flor"), await person("a"), await person("b")];
    const [member, follower, stranger] = [await person("member"), await person("follower"), await person("stranger")];
    await groupWith([flor.id, member.id, a.id], "uno");
    // a y b siguen a Flor. Cada uno que mira sigue solo a `a`; quien no tiene nada en común, a nadie.
    await prisma.follow.createMany({ data: [a, b, follower].map((u) => ({ followerId: u.id, followingId: flor.id })) });
    await prisma.follow.createMany({ data: [member, follower].map((u) => ({ followerId: u.id, followingId: a.id })) });
    for (const viewer of [member, follower]) {
      const mutual = await getMutualFollowers(viewer.id, flor.id);
      expect([mutual.count, mutual.top.map((u) => u.name)]).toEqual([1, ["a"]]);
    }
    expect(await getMutualFollowers(stranger.id, flor.id)).toEqual({ count: 0, top: [] });
    expect(await getMutualFollowers(flor.id, flor.id)).toEqual({ count: 0, top: [] });
  });

  it("getMutualFollowers: una cuenta cerrada no se nombra ni se cuenta, y el perfil de una cerrada no dice nada", async () => {
    const [me, flor, a, b] = [await person("me"), await person("flor"), await person("a"), await person("b")];
    await prisma.follow.createMany({ data: [a, b].flatMap((u) => [{ followerId: u.id, followingId: flor.id }, { followerId: me.id, followingId: u.id }]) });
    // Cerrada pero con sus filas todavía: el corte entre el cierre y la limpieza.
    await prisma.user.update({ where: { id: a.id }, data: { deletedAt: NOW } });
    const mutual = await getMutualFollowers(me.id, flor.id);
    expect([mutual.count, mutual.top.map((u) => u.name)]).toEqual([1, ["b"]]);
    await prisma.user.update({ where: { id: flor.id }, data: { deletedAt: NOW } });
    expect(await getMutualFollowers(me.id, flor.id)).toEqual({ count: 0, top: [] });
  });

  it("getGroupSizes no cuenta a quien se fue", async () => {
    const [me, a] = [await person("me"), await person("a")];
    const { group } = await groupWith([me.id, a.id], "uno");
    await prisma.groupMember.updateMany({ where: { userId: a.id }, data: { leftAt: NOW } });
    expect((await getGroupSizes([group.id])).get(group.id)).toBe(1);
    expect((await getGroupSizes([])).size).toBe(0);
  });

  it("getSeasonsTogether trae solo grupos en común y respeta lo que la vista tapa", async () => {
    const [me, a] = [await person("me"), await person("a")];
    const { season } = await groupWith([me.id, a.id], "uno");
    await groupWith([a.id], "dos");
    view.standingsView.mockResolvedValue({ mode: "hidden", revealed: false, sealed: false, totalWeeks: 9, me: row(me.id, 2, 300), above: null, rows: [row(a.id, null, null), row(me.id, 2, 300)], inactive: [] });
    const cards = await getSeasonsTogether(me.id, a.id, NOW);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ seasonName: "Verano", total: 2, viewer: { points: 300 }, subject: { rank: null, points: null } });
    expect(view.standingsView).toHaveBeenCalledWith({ seasonId: season.id, viewerId: me.id });
  });

  it("getSeasonsTogether: si uno de los dos se fue o está descalificado, no hay tarjeta", async () => {
    const [me, a] = [await person("me"), await person("a")];
    await groupWith([me.id, a.id], "uno");
    const base = { mode: "all", revealed: false, sealed: false, totalWeeks: 9, above: null };
    for (const state of ["left", "disqualified"]) {
      const mine = { ...row(me.id, null, null), state };
      view.standingsView.mockResolvedValue({ ...base, me: mine, rows: [row(a.id, 1, 300)], inactive: [mine] });
      expect(await getSeasonsTogether(me.id, a.id, NOW)).toEqual([]);
      expect(await getSeasonsTogether(me.id, me.id, NOW)).toEqual([]);
      const theirs = { ...row(a.id, null, null), state };
      view.standingsView.mockResolvedValue({ ...base, me: row(me.id, 1, 300), rows: [row(me.id, 1, 300)], inactive: [theirs] });
      expect(await getSeasonsTogether(me.id, a.id, NOW)).toEqual([]);
    }
  });

  it("getAwardsWon espera la publicación y no muestra grupos ajenos", async () => {
    const [me, a] = [await person("me"), await person("a")];
    const { season } = await groupWith([a.id], "uno");
    await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "most_days", winners: { create: { userId: a.id, value: 14 } } } });
    expect(await getAwardsWon(a.id, a.id)).toEqual([]);
    await prisma.season.update({ where: { id: season.id }, data: { resultsPublishedAt: NOW } });
    expect(await getAwardsWon(a.id, a.id)).toMatchObject([{ name: "El más constante", seasonName: "Verano" }]);
    expect(await getAwardsWon(me.id, a.id)).toEqual([]);
  });

  it("getAwardsWon: al irte del grupo tus premios siguen en tu perfil, y en el ajeno no cambia nada", async () => {
    const [me, a] = [await person("me"), await person("a")];
    const { season } = await groupWith([me.id, a.id], "uno");
    await prisma.season.update({ where: { id: season.id }, data: { resultsPublishedAt: NOW } });
    for (const [userId, awardType] of [[me.id, "most_days"], [a.id, "most_minutes"]] as const)
      await prisma.seasonAward.create({ data: { seasonId: season.id, awardType, winners: { create: { userId, value: 14 } } } });
    await prisma.groupMember.updateMany({ where: { userId: me.id }, data: { leftAt: NOW } });
    expect(await getAwardsWon(me.id, me.id)).toHaveLength(1);
    expect(await getAwardsWon(me.id, a.id)).toEqual([]);
  });
});
