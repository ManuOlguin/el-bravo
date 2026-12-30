import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { GET } from "@/app/api/cron/seasons/route";
import { recomputeSeason } from "@/src/server/scoring";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { closeAccount } from "./identity";
import { addPhoto, makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train } from "./testing/fixtures";
import { deletedKeys, resetStorageMock, stored } from "./testing/storage-mock";

const run = async () => {
  const res = await GET(new Request("http://test/api/cron/seasons", { headers: { authorization: "Bearer secreto-de-prueba" } }));
  return { status: res.status, body: await res.json() };
};

beforeEach(async () => {
  await resetDb();
  resetStorageMock();
  vi.stubEnv("CRON_SECRET", "secreto-de-prueba");
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Como si el servidor se hubiera cortado apenas cerrada la cuenta: grupo con otra persona, grupo sola, temporada en curso y foto. */
async function cutShort() {
  const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
  const cat = await makeCategory();
  const group = await makeGroup("G", [beto.id, ana.id]);
  const solo = await makeGroup("Solo Ana", [ana.id]);
  const [workout] = await train(ana.id, cat.id, MONDAY, 3);
  await train(beto.id, cat.id, MONDAY, 2);
  await addPhoto(workout.id);
  stored.add(`avatars/${ana.id}/vieja.webp`);
  const season = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-29" });
  await recomputeSeason(season.id, { now: NOW });
  const [mine] = await getSeasonStandings(season.id);
  await closeAccount(ana.id, NOW);
  const expectDone = async () => {
    expect(await prisma.activity.count({ where: { userId: ana.id } })).toBe(0);
    expect(await prisma.activity.count({ where: { userId: beto.id } })).toBe(2);
    expect(await prisma.group.findMany({ select: { id: true } })).toEqual([{ id: group.id }]);
    expect(await prisma.group.count({ where: { id: solo.id } })).toBe(0);
    expect((await getSeasonStandings(season.id)).map((s) => s.userId)).toEqual([beto.id]);
    expect((await getInactiveStandings(season.id)).map((s) => [s.userId, s.state, s.points, s.daysTrained])).toEqual([[ana.id, "left", mine.points, 3]]);
    expect([...new Set(deletedKeys)].sort()).toEqual([`activities/${workout.id}/f-thumb.webp`, `activities/${workout.id}/f.webp`, `avatars/${ana.id}/vieja.webp`].sort());
  };
  return { expectDone };
}

describe("el cron diario", () => {
  it("termina una cuenta borrada a medias", async () => {
    const { expectDone } = await cutShort();
    expect(await run()).toMatchObject({ status: 200, body: { ok: true, accounts: { checked: 1, pending: 0 } } });
    await expectDone();
    expect((await run()).body.accounts).toEqual({ checked: 1, pending: 0 }); // otra vez no cambia nada
    await expectDone();
  });

  it("dos corridas a la vez no rompen nada", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {}); // la que llega segunda puede dejar algo para la próxima
    const { expectDone } = await cutShort();
    for (const r of await Promise.all([run(), run()])) expect(r).toMatchObject({ status: 200, body: { ok: true, accounts: { checked: 1 } } });
    expect((await run()).body.accounts).toEqual({ checked: 1, pending: 0 });
    await expectDone();
  });

  it("si el repaso falla, lo demás ya quedó hecho", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(prisma.user, "findMany").mockRejectedValueOnce(new Error("base caída"));
    expect(await run()).toMatchObject({ status: 200, body: { ok: true, finalized: [], published: [], accounts: null } });
  });
});
