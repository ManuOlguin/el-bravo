import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { BADGES } from "@/prisma/seed/badges";
import { zonedToUtc } from "@/src/lib/time";
import { recomputeUserBadges } from "@/src/server/badges";
import { applyBadgeRanks, planBadgeRanks, printBadgeRanks, revertBadgeRanks, type BadgeRanksRevert } from "./badge-ranks";

const TZ = "America/Argentina/Buenos_Aires";
/** Como están hoy en producción: tres niveles salvo El Persistente. */
const OLD = [
  { code: "EL_PERSISTENTE", metric: "total_workouts", params: {}, levels: [10, 50, 150, 300] },
  { code: "TODOTERRENO", metric: "distinct_categories", params: {}, levels: [3, 5, 8] },
  { code: "GYM_RAT", metric: "category_workouts", params: { categories: ["strength"] }, levels: [2, 50, 150] },
];

const catalog = () => prisma.badge.findMany({ orderBy: { code: "asc" }, include: { levels: { orderBy: { level: "asc" }, select: { level: true, threshold: true } } } });
const rows = () => prisma.userBadge.findMany({ orderBy: [{ userId: "asc" }, { badgeId: "asc" }], select: { userId: true, badgeId: true, level: true, progress: true, achievedAt: true } });
const run = async () => {
  let saved: BadgeRanksRevert | null = null;
  await applyBadgeRanks(await planBadgeRanks(), (x) => (saved = JSON.parse(JSON.stringify(x))));
  return saved as BadgeRanksRevert | null;
};

async function setup() {
  for (const [i, b] of OLD.entries()) {
    await prisma.badge.create({
      data: { code: b.code, name: b.code, description: "", metric: b.metric, params: b.params, iconKey: "flame", sortOrder: i + 1, levels: { create: b.levels.map((threshold, j) => ({ level: j + 1, threshold })) } },
    });
  }
  const strength = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza" } });
  const [ana, beto] = await Promise.all(["ana", "beto"].map((n) => prisma.user.create({ data: { email: `${n}@x.com`, passwordHash: "x", timezone: TZ } })));
  for (const d of ["2026-12-01", "2026-12-02"]) await prisma.activity.create({ data: { userId: ana.id, activityCategoryId: strength.id, startedAt: zonedToUtc(d, "22:00", TZ), durationMinutes: 95 } });
  await recomputeUserBadges(ana.id);
  await prisma.userBadge.updateMany({ where: { level: { gt: 0 } }, data: { achievedAt: new Date("2026-12-02T12:00:00Z") } });
  return { ana, beto, strength };
}

describe("badge-ranks", () => {
  beforeEach(resetDb);

  it("simular no escribe y nombra lo que cambia", async () => {
    const { ana } = await setup();
    const [before, mine] = [await catalog(), await rows()];
    const plan = await planBadgeRanks();
    const lines: string[] = [];
    printBadgeRanks(plan, (l) => lines.push(l));
    expect(lines).toEqual([
      "Insignias nuevas: 31",
      "Insignias que cambian: 3",
      "Personas que se recalculan: 2. No se manda ningún aviso.",
      // Gym Rat pedía 2 y ahora 10: el rango baja.
      expect.stringContaining(`${plan.people[0].userId}: `),
      expect.stringContaining(`${plan.people[1].userId}: `),
    ]);
    expect(plan.people.find((p) => p.userId === ana.id)!.ranks).toEqual([{ name: "Fondo Largo", from: 0, to: 1 }, { name: "Gym Rat", from: 1, to: 0 }]);
    expect([await catalog(), await rows()]).toEqual([before, mine]);
  });

  it("carga el catálogo y los rangos, sin notificar; la segunda vez no hace nada", async () => {
    const { ana, beto } = await setup();
    const plan = await planBadgeRanks();
    await run();
    expect(Object.fromEntries((await catalog()).map((b) => [b.code, b.levels.map((l) => l.threshold)]))).toEqual(Object.fromEntries(BADGES.map((b) => [b.code, b.levels])));
    expect(await prisma.userBadge.count({ where: { userId: ana.id } })).toBe(34);
    expect(await prisma.userBadge.count({ where: { userId: beto.id } })).toBe(34);
    // Lo que se simuló es lo que quedó.
    const won = await prisma.userBadge.findMany({ where: { userId: ana.id, level: { gt: 0 } }, include: { badge: true } });
    expect(won.map((w) => [w.badge.name, w.level])).toEqual(plan.people.find((p) => p.userId === ana.id)!.ranks.filter((r) => r.to > 0).map((r) => [r.name, r.to]));
    expect(await prisma.notification.count()).toBe(0);

    expect(await planBadgeRanks()).toEqual({ create: [], update: [], retire: [], people: [] });
    expect(await run()).toBeNull();
  });

  it("deshacer deja el catálogo, los rangos y las fechas como estaban", async () => {
    const { ana } = await setup();
    const [before, mine] = [await catalog(), await rows()];
    const saved = await run();
    await revertBadgeRanks(saved!, () => {});
    expect(await catalog()).toEqual(before);
    // Quien no tenía filas queda con las suyas en cero.
    expect((await rows()).filter((r) => r.userId === ana.id)).toEqual(mine);
  });
});
