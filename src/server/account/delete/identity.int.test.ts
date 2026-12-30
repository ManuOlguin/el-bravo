import type { NotificationType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { createPasswordReset } from "@/src/server/account/password-reset";
import { verifyPassword } from "@/src/server/account/passwords";
import { closeAccount, deletedEmail } from "./identity";
import { BASE, makeGroup, makeUser, NOW } from "./testing/fixtures";

beforeEach(resetDb);

describe("closeAccount", () => {
  it("vacía la fila, corta las sesiones y libera el correo", async () => {
    const ana = await makeUser("Ana");
    await prisma.user.update({ where: { id: ana.id }, data: { photoUrl: `${BASE}/avatars/${ana.id}/f.webp`, bio: "hola", weeklyGoal: 5, timezone: "Europe/Madrid", timezoneSource: "manual", emailVerifiedAt: NOW } });
    expect(await closeAccount(ana.id, NOW)).toEqual({ photoKeys: [`avatars/${ana.id}/f.webp`, `avatars/${ana.id}/f-thumb.webp`] });

    expect(await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).toMatchObject({
      email: deletedEmail(ana.id), passwordHash: "", name: null, photoUrl: null, bio: null, weeklyGoal: 3,
      timezone: "America/Argentina/Buenos_Aires", timezoneSource: null, emailVerifiedAt: null, isActive: false, deletedAt: NOW, tokenVersion: ana.tokenVersion + 1,
    });
    expect(await verifyPassword("", "")).toBe(false);
    expect(await createPasswordReset(deletedEmail(ana.id))).toBeNull();
    // La misma persona se puede registrar otra vez con su correo.
    expect((await prisma.user.create({ data: { email: ana.email, passwordHash: "y" } })).id).not.toBe(ana.id);
  });

  it("borra lo suyo en las dos puntas y no toca lo de los demás", async () => {
    const [ana, beto, caro] = [await makeUser("Ana"), await makeUser("Beto"), await makeUser("Caro")];
    const badge = await prisma.badge.create({ data: { code: "B", name: "B", description: "", metric: "m" } });
    await prisma.follow.createMany({
      data: [
        { followerId: ana.id, followingId: beto.id },
        { followerId: beto.id, followingId: ana.id },
        { followerId: caro.id, followingId: beto.id },
      ],
    });
    const notification = (recipientId: string, actorId: string) => ({ recipientId, actorId, type: "new_follower" as const, dedupeKey: `${recipientId}:${actorId}` });
    await prisma.notification.createMany({ data: [notification(ana.id, beto.id), notification(beto.id, ana.id), notification(beto.id, caro.id)] });
    for (const userId of [ana.id, beto.id]) {
      await prisma.device.create({ data: { userId, platform: "web" } });
      await prisma.notificationPreference.create({ data: { userId, type: "new_follower" } });
      await prisma.passwordResetToken.create({ data: { userId, tokenHash: userId, expiresAt: NOW } });
      await prisma.userBadge.create({ data: { userId, badgeId: badge.id } });
      await prisma.userWeeklyGoal.create({ data: { userId, effectiveFrom: "2026-11-02", goal: 3 } });
    }
    await closeAccount(ana.id, NOW);

    const mine = { where: { userId: ana.id } };
    const theirs = { where: { userId: beto.id } };
    const counts = async (w: typeof mine) => [
      await prisma.device.count(w), await prisma.notificationPreference.count(w), await prisma.passwordResetToken.count(w),
      await prisma.userBadge.count(w), await prisma.userWeeklyGoal.count(w),
    ];
    expect(await counts(mine)).toEqual([0, 0, 0, 0, 0]);
    expect(await counts(theirs)).toEqual([1, 1, 1, 1, 1]);
    expect(await prisma.follow.findMany({ select: { followerId: true } })).toEqual([{ followerId: caro.id }]);
    expect(await prisma.notification.findMany({ select: { recipientId: true, actorId: true } })).toEqual([{ recipientId: beto.id, actorId: caro.id }]);
  });

  it("borra también las notificaciones que lo nombran sin ser quien las causó", async () => {
    const [ana, beto, caro] = [await makeUser("Ana"), await makeUser("Beto"), await makeUser("Caro")];
    const about = (type: "group_owner_changed" | "season_rules_changed", data: Record<string, string>, dedupeKey: string) =>
      prisma.notification.create({ data: { recipientId: beto.id, actorId: caro.id, type, data, dedupeKey } });
    await about("group_owner_changed", { newOwnerId: ana.id, newOwnerName: "Ana" }, "1");
    await about("season_rules_changed", { kind: "member_disqualified", userId: ana.id, name: "Ana" }, "2");
    const kept = [
      await about("group_owner_changed", { newOwnerId: caro.id, newOwnerName: "Caro" }, "3"),
      await about("season_rules_changed", { reason: "dates" }, "4"),
    ];
    await closeAccount(ana.id, NOW);
    expect((await prisma.notification.findMany({ select: { id: true } })).map((n) => n.id).sort()).toEqual(kept.map((n) => n.id).sort());
  });

  it("de los tipos nuevos se van las que causó, y quedan las que no son de nadie", async () => {
    const [ana, beto, caro] = [await makeUser("Ana"), await makeUser("Beto"), await makeUser("Caro")];
    const add = (type: NotificationType, actorId: string | null, data: Record<string, string | number> = {}) =>
      prisma.notification.create({ data: { recipientId: beto.id, actorId, type, data, dedupeKey: `${type}:${actorId}` } });
    for (const type of ["rival_close", "season_closed_early", "season_rules_changed", "rank_overtaken"] as const) await add(type, ana.id);
    const kept = [
      await add("rival_close", caro.id, { points: 3 }),
      await add("season_results_published", null, { seasonName: "Verano" }),
      await add("season_results_pending", null, { kind: "reminder" }),
      await add("season_days_left", null, { days: 3 }),
      await add("week_last_day", null),
    ];
    await closeAccount(ana.id, NOW);
    expect((await prisma.notification.findMany({ select: { id: true } })).map((n) => n.id).sort()).toEqual(kept.map((n) => n.id).sort());
  });

  it("la notificación al nuevo dueño queda, sin decir quién se fue", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const n = await prisma.notification.create({ data: { recipientId: beto.id, actorId: ana.id, type: "group_owner_changed", data: { newOwnerId: beto.id, newOwnerName: "Beto" }, dedupeKey: "1" } });
    await closeAccount(ana.id, NOW);
    expect(await prisma.notification.findMany({ select: { id: true, actorId: true } })).toEqual([{ id: n.id, actorId: null }]);
  });

  it.each([
    ["dueña", true, "Sos dueño de Los Bravos. Antes de borrar tu cuenta, pasale el grupo a otra persona."],
    ["única admin de un grupo sin dueño", false, "Sos el único admin de Los Bravos. Antes de borrar tu cuenta, nombrá a otro."],
  ])("%s, con gente: no cambia nada", async (_, owner, message) => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const group = await makeGroup("Los Bravos", [ana.id, beto.id]);
    if (!owner) await prisma.group.update({ where: { id: group.id }, data: { ownerId: null } });
    await prisma.device.create({ data: { userId: ana.id, platform: "web" } });
    await expect(closeAccount(ana.id, NOW)).rejects.toThrow(message);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).toEqual(ana);
    expect(await prisma.device.count()).toBe(1);
  });

  it("dos veces es lo mismo que una", async () => {
    const ana = await makeUser("Ana");
    await closeAccount(ana.id, NOW);
    const first = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    expect(await closeAccount(ana.id, new Date("2026-12-01T00:00:00Z"))).toBeNull();
    expect(await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).toEqual(first);
  });
});
