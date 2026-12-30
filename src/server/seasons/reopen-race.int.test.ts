import type { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";
import { AFTER, blindSeason } from "@/tests/setup/blind-season";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const between = vi.hoisted(() => ({ run: null as null | (() => Promise<unknown>) }));
vi.mock("@/src/server/notifications/preferences", async (orig) => {
  const real = await orig<typeof import("@/src/server/notifications/preferences")>();
  return {
    ...real,
    loadPrefs: async (...a: Parameters<typeof real.loadPrefs>) => {
      const run = between.run;
      between.run = null;
      await run?.();
      return real.loadPrefs(...a);
    },
  };
});

import { openSeasonResultsAction, publishSeasonResultsAction } from "@/src/server/actions/seasons";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { publishSeasonResults, reopenSeason } from "@/src/server/scoring/recompute";
import { publishUntouchedSeasons } from "./lifecycle";
import { seasonGates, standingsView } from "./visibility";

const REOPENED = { finalizedAt: null, resultsPublishedAt: null, resultsOpenedAt: null, resultsOpenedById: null, resultsDelivery: null };
const stateOf = (id: string) => prisma.season.findUniqueOrThrow({ where: { id }, select: { finalizedAt: true, resultsPublishedAt: true, resultsOpenedAt: true, resultsOpenedById: true, resultsDelivery: true } });
const as = async (u: { id: string; email: string }) => void cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));

/** El dueño reabre con la fila tomada, y la acción, que ya la leyó cerrada, escribe recién después. */
async function whileReopening<T>(seasonId: string, action: () => Promise<T>): Promise<T> {
  let running!: Promise<T>;
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw`SELECT id FROM \`Season\` WHERE id = ${seasonId} FOR UPDATE`;
    running = action();
    await new Promise((r) => setTimeout(r, 400));
    await tx.season.update({ where: { id: seasonId }, data: REOPENED });
  });
  return running;
}

describe("reabrir gana siempre", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
    between.run = null;
  });

  async function nobodySees(seasonId: string, ids: string[]) {
    expect(await stateOf(seasonId)).toEqual(REOPENED);
    for (const viewerId of ids) expect((await standingsView({ seasonId, viewerId, now: AFTER })).sealed).toBe(true);
  }

  it("reabre mientras un admin publica o abre", async () => {
    for (const action of [(id: string) => publishSeasonResultsAction(id, "app"), (id: string) => openSeasonResultsAction(id)]) {
      await resetDb();
      const { users, season } = await blindSeason("hidden", "closed");
      await as(users.flor);
      expect((await whileReopening(season.id, () => action(season.id))).ok).toBe(false);
      await nobodySees(season.id, [users.flor.id, users.fede.id]);
      expect(await prisma.notification.count({ where: { type: "season_results_published" } })).toBe(0);
    }
  });

  it("publicar una reabierta no hace nada", async () => {
    const { users, season } = await blindSeason("hidden", "closed");
    await prisma.season.update({ where: { id: season.id }, data: REOPENED });
    await publishSeasonResults(season.id);
    await nobodySees(season.id, [users.flor.id, users.fede.id]);
  });

  it("reabre mientras corre el cron que publica solo", async () => {
    const { users, season } = await blindSeason("hidden", "closed");
    const later = new Date(AFTER.getTime() + 20 * 86_400_000);
    // Con todos los admins sin notificaciones no espera la advertencia: publica en esta pasada.
    await prisma.notificationPreference.create({ data: { userId: users.flor.id, type: "season_results_pending", inApp: false, push: false } });
    between.run = () => reopenSeason(season.id, { now: AFTER });
    expect(await publishUntouchedSeasons(later)).toEqual([]);
    await nobodySees(season.id, [users.flor.id, users.fede.id]);
  });

  it("una reabierta que quedó marcada como publicada sigue tapada", async () => {
    const { users, season } = await blindSeason("hidden", "published");
    await prisma.season.update({ where: { id: season.id }, data: { finalizedAt: null, resultsOpenedAt: AFTER } });
    for (const viewerId of [users.flor.id, users.fede.id]) expect(await standingsView({ seasonId: season.id, viewerId, now: AFTER })).toMatchObject({ sealed: true, rows: [] });
    expect((await seasonGates([season.id], AFTER)).get(season.id)?.phase).toBe("sealed");
  });
});
