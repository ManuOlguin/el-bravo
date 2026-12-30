import { afterEach, describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { getUserStats } from "@/src/server/stats";
import { setWeeklyGoal } from "@/src/server/stats/goal";
import { getFriendsFeed } from "./feed";

async function setup() {
  const mk = (name: string) => prisma.user.create({ data: { email: `${name}@t.com`, passwordHash: "x", name } });
  const ana = await mk("ana");
  const beto = await mk("beto");
  const caro = await mk("caro");
  const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  await prisma.follow.create({ data: { followerId: ana.id, followingId: beto.id } }); // Ana sigue a Beto (no a Caro)
  await prisma.follow.create({ data: { followerId: caro.id, followingId: ana.id } }); // Caro sigue a Ana: no suma al feed de Ana
  const act = (userId: string, iso: string, notes = "NOTA-SECRETA") =>
    prisma.activity.create({ data: { userId, activityCategoryId: cat.id, startedAt: new Date(iso), durationMinutes: 40, notes } });
  return { ana, beto, caro, cat, act };
}

describe("feed de amigos", () => {
  beforeEach(resetDb);
  afterEach(() => vi.unstubAllEnvs());

  it("solo seguidos y propias, en orden descendente, sin notas", async () => {
    const { ana, beto, caro, act } = await setup();
    const b1 = await act(beto.id, "2026-10-30T10:00:00Z");
    const a1 = await act(ana.id, "2026-10-30T12:00:00Z");
    await act(caro.id, "2026-10-30T13:00:00Z");
    const { items, nextCursor } = await getFriendsFeed(ana.id, {});
    expect(items.map((i) => i.activityId)).toEqual([a1.id, b1.id]);
    expect(nextCursor).toBeNull();
    expect(items[1]).toEqual({
      activityId: b1.id,
      user: { id: beto.id, name: "beto", photoUrl: null, deletedAt: null },
      categoryName: "Running",
      categorySlug: "running",
      title: "Running",
      startedAt: b1.startedAt,
      durationMinutes: 40,
      photos: [],
      metWeek: false,
      publicNote: null,
      reactions: [],
    });
    expect(JSON.stringify(items)).not.toContain("NOTA-SECRETA");
    expect(JSON.stringify(items)).not.toContain("@t.com");
  });

  it("trae la nota para los amigos y nunca la privada", async () => {
    const { ana, beto, caro, act } = await setup();
    await act(beto.id, "2026-10-30T10:00:00Z");
    await prisma.activity.updateMany({ where: { userId: beto.id }, data: { publicNote: "Hoy sí" } });
    const { items } = await getFriendsFeed(ana.id, {});
    expect(items[0].publicNote).toBe("Hoy sí");
    expect(JSON.stringify(items)).not.toContain("NOTA-SECRETA");
    // Caro no sigue a Beto: en su actividad no aparece.
    expect(JSON.stringify(await getFriendsFeed(caro.id, {}))).not.toContain("Hoy sí");
  });

  it("pagina con cursor sin duplicados ni huecos (incluye empates de startedAt)", async () => {
    const { ana, beto, act } = await setup();
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) ids.push((await act(beto.id, `2026-10-${10 + i}T10:00:00Z`)).id);
    for (let i = 0; i < 3; i++) ids.push((await act(ana.id, "2026-10-20T10:00:00Z")).id); // mismo instante
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await getFriendsFeed(ana.id, { cursor, limit: 3 });
      seen.push(...page.items.map((i) => i.activityId));
      cursor = page.nextCursor ?? undefined;
      pages++;
    } while (cursor && pages < 10);
    expect(pages).toBe(4);
    expect(new Set(seen).size).toBe(10);
    expect(seen.sort()).toEqual([...ids].sort());
  });

  it("trae las reacciones resumidas y la foto (miniatura)", async () => {
    const { ana, beto, act } = await setup();
    const b1 = await act(beto.id, "2026-10-30T10:00:00Z");
    await prisma.activityMedia.create({ data: { activityId: b1.id, url: "https://img/full.webp", thumbUrl: "https://img/t.webp", position: 0 } });
    await prisma.reaction.create({ data: { activityId: b1.id, userId: ana.id, emoji: "fire" } });
    const { items } = await getFriendsFeed(ana.id, {});
    expect(items[0]).toMatchObject({
      photos: [{ url: "https://img/full.webp", thumbUrl: "https://img/t.webp" }],
      reactions: [{ emoji: "🔥", count: 1, mine: true, users: [{ id: ana.id, name: "ana" }] }],
    });
  });

  it("título de la rutina y todas las fotos listas, en orden", async () => {
    const { ana, beto, act } = await setup();
    const routine = await prisma.routine.create({ data: { name: "Full body rápido", userId: beto.id } });
    const b1 = await act(beto.id, "2026-10-30T10:00:00Z");
    await prisma.activity.update({ where: { id: b1.id }, data: { routineId: routine.id } });
    await prisma.activityMedia.createMany({
      data: [
        { activityId: b1.id, url: "https://img/2.webp", position: 1 },
        { activityId: b1.id, url: "https://img/1.webp", thumbUrl: "https://img/1t.webp", position: 0 },
        { activityId: b1.id, url: "https://img/3.webp", position: 2, status: "pending" },
      ],
    });
    const { items } = await getFriendsFeed(ana.id, {});
    expect(items[0].title).toBe("Full body rápido");
    expect(items[0].photos.map((p) => [p.url, p.thumbUrl])).toEqual([["https://img/1.webp", "https://img/1t.webp"], ["https://img/2.webp", null]]);
  });

  it("metWeek marca solo el entrenamiento que completó la semana, aunque los otros no estén en la página", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-10-26");
    const { ana, beto, act } = await setup();
    await prisma.user.update({ where: { id: beto.id }, data: { weeklyGoal: 2 } });
    await act(beto.id, "2026-10-26T12:00:00Z"); // lunes
    await act(beto.id, "2026-10-26T20:00:00Z"); // el mismo día: no suma otro
    const second = await act(beto.id, "2026-10-28T12:00:00Z");
    const third = await act(beto.id, "2026-10-30T12:00:00Z");
    const { items } = await getFriendsFeed(ana.id, { limit: 2 });
    expect(items.map((i) => [i.activityId, i.metWeek])).toEqual([[third.id, false], [second.id, true]]);
  });

  it("cambia su objetivo de 3 a 5 a mitad de semana: la tarjeta, \"Tu semana\" y la racha siguen midiendo esta semana con 3", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-10-19");
    const { ana, act } = await setup();
    await prisma.user.update({
      where: { id: ana.id },
      data: { timezone: "America/Argentina/Buenos_Aires", weeklyGoal: 3, weeklyGoals: { create: [{ effectiveFrom: "1970-01-05", goal: 3 }] } },
    });
    const met = async () => (await getFriendsFeed(ana.id, {})).items.filter((i) => i.metWeek).map((i) => i.activityId);
    await act(ana.id, "2026-10-26T12:00:00Z");
    await act(ana.id, "2026-10-27T12:00:00Z");
    await setWeeklyGoal(ana.id, 5, new Date("2026-10-27T15:00:00Z"));
    const now = new Date("2026-10-28T15:00:00Z");
    expect((await getUserStats(ana.id, { now })).thisWeek).toMatchObject({ done: 2, goal: 3 });
    expect(await met()).toEqual([]);

    const third = await act(ana.id, "2026-10-28T12:00:00Z");
    const stats = await getUserStats(ana.id, { now });
    expect(stats.thisWeek).toMatchObject({ done: 3, goal: 3 });
    expect(stats.currentStreakWeeks).toBe(1);
    expect(await met()).toEqual([third.id]);

    // La semana siguiente ya pide 5; la que cumplió con 3 queda cumplida.
    const next = [];
    for (const day of ["02", "03", "04", "05"]) next.push(await act(ana.id, `2026-11-${day}T12:00:00Z`));
    const thursday = new Date("2026-11-05T15:00:00Z");
    expect((await getUserStats(ana.id, { now: thursday })).thisWeek).toMatchObject({ done: 4, goal: 5 });
    expect(await met()).toEqual([third.id]);
    const fifth = await act(ana.id, "2026-11-06T12:00:00Z");
    expect(await met()).toEqual([fifth.id, third.id]);
    expect((await getUserStats(ana.id, { now: new Date("2026-11-06T15:00:00Z") })).currentStreakWeeks).toBe(2);
  });

  it("la semana cumplida se cuenta con los días de quien entrenó, no con los de quien mira", async () => {
    const { ana, beto, act } = await setup();
    await prisma.user.update({ where: { id: ana.id }, data: { timezone: "America/Argentina/Buenos_Aires" } });
    await prisma.user.update({ where: { id: beto.id }, data: { timezone: "Europe/Madrid", weeklyGoal: 2 } });
    await act(beto.id, "2026-10-28T22:30:00Z"); // miércoles 23:30 en Madrid; 19:30 en Buenos Aires
    const second = await act(beto.id, "2026-10-28T23:30:00Z"); // jueves 0:30 en Madrid; en Buenos Aires sigue siendo miércoles
    const { items } = await getFriendsFeed(ana.id, {});
    expect(items.map((i) => [i.activityId === second.id, i.metWeek])).toEqual([[true, true], [false, false]]);
  });

  it("las semanas cumplidas salen de una consulta de personas y una de entrenamientos, sin importar cuánta gente haya", async () => {
    const { ana, beto, caro, act } = await setup();
    await prisma.follow.create({ data: { followerId: ana.id, followingId: caro.id } });
    await prisma.user.updateMany({ data: { weeklyGoal: 1 } });
    await prisma.userWeeklyGoal.create({ data: { userId: beto.id, effectiveFrom: "2026-10-05", goal: 2 } });
    // Beto entrenó en dos semanas separadas: la del medio no se muestra ni se mezcla.
    const [b1, b2] = [await act(beto.id, "2026-10-06T12:00:00Z"), await act(beto.id, "2026-10-20T12:00:00Z")];
    const c = await act(caro.id, "2026-10-07T12:00:00Z");
    const a = await act(ana.id, "2026-10-08T12:00:00Z");
    const spies = [vi.spyOn(prisma.user, "findMany"), vi.spyOn(prisma.user, "findUnique"), vi.spyOn(prisma.activity, "findMany"), vi.spyOn(prisma.follow, "findMany")];
    const { items } = await getFriendsFeed(ana.id, { following: [beto.id, caro.id] });
    const calls = spies.map((s) => s.mock.calls.length);
    spies.forEach((s) => s.mockRestore());
    expect(Object.fromEntries(items.map((i) => [i.activityId, i.metWeek]))).toEqual({ [a.id]: true, [c.id]: true, [b1.id]: false, [b2.id]: false });
    expect(calls).toEqual([1, 0, 2, 0]); // actividades: la página y las de esas semanas
    expect((await getFriendsFeed(ana.id, {})).items).toEqual(items);
  });
});
