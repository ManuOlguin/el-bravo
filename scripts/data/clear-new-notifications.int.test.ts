import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { clearNewNotifications as script, type Cleared } from "./clear-new-notifications";

describe("clear-new-notifications", () => {
  beforeEach(resetDb);

  async function seed() {
    const u = await prisma.user.create({ data: { email: "ana@test.com", name: "Ana", passwordHash: "x" } });
    await prisma.notification.create({ data: { recipientId: u.id, type: "rival_close", dedupeKey: "nueva", data: { points: 3 } } });
    await prisma.notification.create({ data: { recipientId: u.id, type: "week_last_day", dedupeKey: "nueva-sin-datos" } });
    await prisma.notification.create({ data: { recipientId: u.id, type: "reaction_received", dedupeKey: "vieja" } });
    await prisma.notificationPreference.create({ data: { userId: u.id, type: "season_days_left", push: false } });
    await prisma.notificationPreference.create({ data: { userId: u.id, type: "reaction_received" } });
  }

  it("simular cuenta y no borra", async () => {
    await seed();
    const lines: string[] = [];
    script.print(await script.plan({}), (l) => lines.push(l));
    expect(lines.join("\n")).toContain("Notificaciones que se borran: 2");
    expect(lines.join("\n")).toContain("Preferencias que se borran: 1");
    expect(await prisma.notification.count()).toBe(3);
  });

  it("borra solo los tipos nuevos, y deshacer los devuelve iguales", async () => {
    await seed();
    const before = await prisma.notification.findMany({ orderBy: { dedupeKey: "asc" } });
    let saved = "";
    await script.apply(await script.plan({}), (d) => void (saved = JSON.stringify(d)), () => {});
    expect(await prisma.notification.findMany({ select: { dedupeKey: true } })).toEqual([{ dedupeKey: "vieja" }]);
    expect(await prisma.notificationPreference.count()).toBe(1);
    expect((await script.plan({})).notifications).toEqual([]); // la segunda vez no hay nada
    await script.revert(JSON.parse(saved) as Cleared, () => {});
    expect(await prisma.notification.findMany({ orderBy: { dedupeKey: "asc" } })).toEqual(before);
    expect(await prisma.notificationPreference.count()).toBe(2);
  });
});
