import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

describe("seedCategories", () => {
  beforeEach(resetDb);

  it("en una base vacía deja los 21 tipos prendidos, con Fútbol y Otra al final", async () => {
    const { seedCategories } = await import("@/prisma/seed/categories");
    expect(await seedCategories()).toBe(21);
    const rows = await prisma.activityCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, isActive: true } });
    expect(rows.every((r) => r.isActive)).toBe(true);
    expect(rows.slice(19)).toEqual([{ slug: "football", name: "Fútbol", isActive: true }, { slug: "other", name: "Otra", isActive: true }]);
  });

  it("volver a correrlo actualiza el nombre, y no prende ni apaga nada", async () => {
    const { seedCategories } = await import("@/prisma/seed/categories");
    await seedCategories();
    await prisma.activityCategory.updateMany({ where: { slug: { in: ["football", "running"] } }, data: { isActive: false, name: "Viejo" } });
    await seedCategories();
    const off = await prisma.activityCategory.findMany({ where: { isActive: false }, orderBy: { sortOrder: "asc" }, select: { name: true } });
    expect(off.map((c) => c.name)).toEqual(["Running", "Fútbol"]);
  });
});
