import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { addDays, localDateOf, localDateToDbDate, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { recomputeSeason } from "@/src/server/scoring/recompute";
import { getMyGroups } from "./my-groups";

const TZ = "America/Argentina/Buenos_Aires";
const NOW = new Date("2026-11-04T15:00:00Z"); // miércoles 4/11, 12:00 en Buenos Aires
const today = localDateOf(NOW, TZ);

beforeEach(async () => {
  await resetDb();
});

async function setup() {
  const [ana, beto] = await Promise.all(["Ana", "Beto"].map((name) => prisma.user.create({ data: { email: `${name}@secret.com`, passwordHash: "x", name } })));
  const gym = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gym", sortOrder: 1 } });
  const group = await prisma.group.create({
    data: {
      name: "Los Bravos", description: "Se juega un asado", timezone: TZ, inviteCode: "ABCD2345",
      members: { create: [{ userId: ana.id, role: "admin", joinedAt: new Date("2026-01-01") }, { userId: beto.id, role: "member", joinedAt: new Date("2026-01-02") }] },
    },
  });
  const season = (name: string, start: number, end: number, members: string[], reveal: "auto" | "manual" = "auto") =>
    prisma.season.create({
      data: {
        groupId: group.id, name, startDate: localDateToDbDate(addDays(today, start)), endDate: localDateToDbDate(addDays(today, end)), resultsReveal: reveal,
        categories: { create: [{ activityCategoryId: gym.id, weight: 1 }] }, members: { create: members.map((userId) => ({ userId })) },
      },
    });
  const train = (userId: string, date: string, time: string) =>
    prisma.activity.create({ data: { userId, activityCategoryId: gym.id, startedAt: zonedToUtc(date, time, TZ), durationMinutes: 45 } });
  return { ana, beto, season, train };
}

describe("getMyGroups", () => {
  it("tu puesto en la temporada en juego y quién entrenó hoy; con tus puntos y los de nadie más; sin código ni emails", async () => {
    const { ana, beto, season, train } = await setup();
    const s = await season("Verano", -10, 10, [ana.id, beto.id]);
    await train(beto.id, today, "08:00");
    await train(ana.id, addDays(today, -1), "23:30"); // ayer en la zona del grupo, hoy en UTC
    await train(beto.id, addDays(today, -1), "08:00");
    await recomputeSeason(s.id, { now: NOW });

    const [g] = await getMyGroups(ana.id, NOW);
    expect(g).toMatchObject({ name: "Los Bravos", description: "Se juega un asado", role: "admin", today });
    expect(g.season).toEqual({ id: s.id, name: "Verano", endDate: addDays(today, 10), state: "live", joined: true, rank: 2, points: 23 });
    expect((await getMyGroups(beto.id, NOW))[0].season).toMatchObject({ rank: 1, points: 46 });
    expect(g.trainedToday.map((u) => u.name)).toEqual(["Beto"]);
    const json = JSON.stringify(g);
    for (const secret of ["ABCD2345", "@secret.com"]) expect(json).not.toContain(secret);
    // Los puntos ajenos, como número suelto: un id al azar puede traer "46" adentro.
    expect(json).not.toMatch(/(?<![\w-])46(?![\w-])/);
  });

  it("no sumado, terminada sin publicar y sin temporada", async () => {
    const { ana, beto, season } = await setup();
    expect((await getMyGroups(ana.id, NOW))[0].season).toBeNull();
    const old = await season("Otoño", -30, -2, [ana.id], "manual");
    expect((await getMyGroups(ana.id, NOW))[0].season).toMatchObject({ id: old.id, state: "unpublished", rank: null });
    await season("Verano", -1, 10, [ana.id]);
    expect((await getMyGroups(beto.id, NOW))[0].season).toMatchObject({ name: "Verano", state: "live", joined: false, rank: null });
  });

  it("quien es de afuera o ya se fue del grupo no ve la tabla", async () => {
    const { ana, beto, season, train } = await setup();
    const s = await season("Verano", -10, 10, [ana.id, beto.id]);
    await train(beto.id, today, "08:00");
    await recomputeSeason(s.id, { now: NOW });
    const outsider = await prisma.user.create({ data: { email: "o@x.com", passwordHash: "x" } });
    expect(await getMyGroups(outsider.id, NOW)).toEqual([]);
    await prisma.groupMember.updateMany({ where: { userId: beto.id }, data: { leftAt: NOW } });
    expect(await getMyGroups(beto.id, NOW)).toEqual([]);
  });

  it("sin grupos, lista vacía", async () => {
    const solo = await prisma.user.create({ data: { email: "solo@x.com", passwordHash: "x" } });
    expect(await getMyGroups(solo.id, NOW)).toEqual([]);
  });
});
