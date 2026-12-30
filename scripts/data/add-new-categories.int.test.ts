import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { recomputeSeason } from "@/src/server/scoring/recompute";
import { applyCategories, NEW_SLUGS, ORIGINAL_SLUGS, planCategories, printCategories, revertCategories, STALE_POINTS_WARNING, type CategoriesPlan } from "./add-new-categories";

const NOW = new Date("2026-12-20T12:00:00Z");
let groupId: string;
let ids: Map<string, string>;

const season = (name: string, slugs: readonly string[], o: { finalized?: boolean; zero?: string } = {}) =>
  prisma.season.create({
    data: {
      groupId, name, startDate: new Date("2026-12-01"), endDate: new Date("2027-02-28"),
      finalizedAt: o.finalized ? new Date("2026-12-20T00:00:00Z") : null,
      categories: { create: slugs.map((s) => ({ activityCategoryId: ids.get(s)!, weight: s === o.zero ? 0 : 1 })) },
    },
  });
const state = async () => ({
  active: await prisma.activityCategory.count({ where: { slug: { in: [...NEW_SLUGS] }, isActive: true } }),
  rows: await prisma.seasonCategory.findMany({
    where: { activityCategory: { slug: { in: [...NEW_SLUGS] } } },
    orderBy: [{ season: { name: "asc" } }, { activityCategory: { sortOrder: "asc" } }],
    select: { season: { select: { name: true } }, activityCategory: { select: { slug: true } }, weight: true },
  }),
});
const run = async () => {
  let saved: CategoriesPlan = { activate: [], enroll: [], skipped: [], ended: [] };
  await applyCategories(await planCategories({ now: NOW }), (x) => (saved = x));
  return saved;
};

describe("add-new-categories", () => {
  beforeEach(async () => {
    await resetDb();
    await prisma.activityCategory.createMany({
      data: [...ORIGINAL_SLUGS, ...NEW_SLUGS].map((slug, i) => ({ slug, name: slug, sortOrder: i + 1, isActive: i < ORIGINAL_SLUGS.length })),
    });
    ids = new Map((await prisma.activityCategory.findMany()).map((c) => [c.slug, c.id]));
    groupId = (await prisma.group.create({ data: { name: "G" } })).id;
  });

  it("las prende, las suma donde estaban los 19 y se puede deshacer", async () => {
    await season("A todas", ORIGINAL_SLUGS);
    await season("B le falta una", [...ORIGINAL_SLUGS, "football"]);
    await season("C elegidas", ["running", "strength"]);
    await season("D una en cero", ORIGINAL_SLUGS, { zero: "dance" });
    await season("E cerrada", ORIGINAL_SLUGS, { finalized: true });
    const before = await state();

    const plan = await planCategories({ now: NOW });
    expect(await state()).toEqual(before); // simular no escribe
    expect(plan.enroll.map((s) => [s.season, s.rows.map((r) => r.name)])).toEqual([["A todas", ["football", "other"]], ["B le falta una", ["other"]]]);
    const lines: string[] = [];
    printCategories(plan, (l) => lines.push(l));
    expect(lines).toContain("  C elegidas · G: 2 de 19 prendidos");
    expect(lines).toContain("  D una en cero · G: 18 de 19 prendidos");

    const saved = await run();
    const after = await state();
    expect(after.active).toBe(2);
    expect(after.rows.map((r) => `${r.season.name}/${r.activityCategory.slug}/${Number(r.weight)}`)).toEqual([
      "A todas/football/1", "A todas/other/1", "B le falta una/football/1", "B le falta una/other/1",
    ]);
    expect(await planCategories({ now: NOW })).toMatchObject({ activate: [], enroll: [] });

    await revertCategories(saved, () => {});
    expect(await state()).toEqual(before);
  });

  it("una terminada sin cerrar no se toca, y lo dice", async () => {
    const s = await season("F terminada", ORIGINAL_SLUGS);
    await prisma.season.update({ where: { id: s.id }, data: { startDate: new Date("2026-09-01"), endDate: new Date("2026-10-31") } });
    const plan = await planCategories({ now: NOW });
    expect(plan.enroll).toEqual([]);
    const lines: string[] = [];
    printCategories(plan, (l) => lines.push(l));
    expect(lines).toContain("Terminadas sin publicar, no se tocan: 1");
    expect(lines).toContain("  F terminada · G");
    await run();
    expect(await prisma.seasonCategory.count({ where: { seasonId: s.id } })).toBe(ORIGINAL_SLUGS.length);
  });

  it("si ya hay entrenamientos de esos tipos, recalcula al sumar; al deshacer no, y avisa", async () => {
    const u = await prisma.user.create({ data: { email: "u@x.com", passwordHash: "x" } });
    const other = await prisma.user.create({ data: { email: "o@x.com", passwordHash: "x" } });
    const s = await season("A", ORIGINAL_SLUGS);
    await prisma.groupMember.create({ data: { groupId, userId: u.id, role: "member" } });
    await prisma.seasonMember.create({ data: { seasonId: s.id, userId: u.id } });
    await prisma.activity.create({ data: { userId: u.id, activityCategoryId: ids.get("football")!, startedAt: new Date("2026-12-10T21:00:00Z"), durationMinutes: 60 } });
    await recomputeSeason(s.id, { now: new Date("2026-12-20T12:00:00Z") });
    const points = async () => (await prisma.seasonStanding.findFirstOrThrow({ where: { seasonId: s.id, userId: u.id } })).points;
    expect(await points()).toBe(0);
    const saved = await run();
    const withFootball = await points();
    expect(withFootball).toBeGreaterThan(0);

    // Está en el grupo y no en la temporada: un recálculo con el código nuevo la sumaría.
    await prisma.groupMember.create({ data: { groupId, userId: other.id, role: "member" } });
    const lines: string[] = [];
    await revertCategories(saved, (l) => lines.push(l));
    expect(await prisma.seasonMember.count({ where: { seasonId: s.id } })).toBe(1);
    expect(await points()).toBe(withFootball); // lo baja el próximo recálculo del código anterior
    expect(lines).toEqual([STALE_POINTS_WARNING]);
  });

  it("se niega a correr sin la migración", async () => {
    await prisma.activityCategory.delete({ where: { slug: "other" } });
    await expect(planCategories({ now: NOW })).rejects.toThrow("prisma migrate deploy");
  });
});
