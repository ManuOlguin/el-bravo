import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { finalizeSeason, recomputeSeason, reopenSeason } from "@/src/server/scoring";
import { detachScores } from "@/src/server/scoring/detach";
import { disqualifyInClosedSeason, undoDisqualification } from "@/src/server/scoring/disqualify";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { standingsView } from "@/src/server/seasons/visibility";
import { kickMember } from "@/src/server/groups/membership";
import { closeAccount, finishDeletedAccount } from "./index";
import { assertNotCompeting, leaveStraySeasons, settleEndedSeasons } from "./seasons";
import { makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train } from "./testing/fixtures";

beforeEach(resetDb);

const deleteAccount = async (id: string) => finishDeletedAccount(id, { now: NOW, backoffMs: 0, ...(await closeAccount(id, NOW)) });

async function setup() {
  const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
  const cat = await makeCategory();
  const group = await makeGroup("G", [beto.id, ana.id]);
  await train(ana.id, cat.id, MONDAY, 3);
  await train(beto.id, cat.id, MONDAY, 1);
  return { ana, beto, cat, group, both: [ana.id, beto.id] };
}

describe("settleEndedSeasons", () => {
  it("cierra las terminadas; publica solo las automáticas; no toca las que siguen", async () => {
    const { ana, cat, group, both } = await setup();
    const manual = await makeSeason(group.id, cat.id, both, { end: "2026-11-08" });
    const auto = await makeSeason(group.id, cat.id, both, { end: "2026-11-08", reveal: "auto" });
    const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await settleEndedSeasons(ana.id, NOW);
    const state = async (id: string) => {
      const s = await prisma.season.findUniqueOrThrow({ where: { id } });
      return [!!s.finalizedAt, !!s.resultsPublishedAt];
    };
    expect(await state(manual.id)).toEqual([true, false]);
    expect(await state(auto.id)).toEqual([true, true]);
    expect(await state(open.id)).toEqual([false, false]);
  });
});

describe("assertNotCompeting", () => {
  it("frena mientras siga activa en una temporada abierta", async () => {
    const { ana, cat, group, both } = await setup();
    const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await expect(assertNotCompeting(ana.id)).rejects.toThrow(open.id);
    await prisma.seasonMember.updateMany({ where: { userId: ana.id }, data: { leftAt: NOW } });
    await expect(assertNotCompeting(ana.id)).resolves.toBeUndefined();
  });

  it("quien está descalificado no compite: no frena", async () => {
    const { ana, cat, group, both } = await setup();
    await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await prisma.seasonMember.updateMany({ where: { userId: ana.id }, data: { disqualifiedAt: NOW } });
    await expect(assertNotCompeting(ana.id)).resolves.toBeUndefined();
  });
});

describe("leaveStraySeasons", () => {
  it("quien compite en un grupo del que ya se fue queda como foto, y deja de frenar", async () => {
    const { ana, beto, cat, group, both } = await setup();
    const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await prisma.groupMember.updateMany({ where: { userId: ana.id }, data: { leftAt: NOW } });
    await expect(assertNotCompeting(ana.id)).rejects.toThrow(open.id);
    await leaveStraySeasons(ana.id, NOW);
    await assertNotCompeting(ana.id);
    expect((await getSeasonStandings(open.id)).map((s) => s.userId)).toEqual([beto.id]);
    expect((await getInactiveStandings(open.id)).map((s) => [s.userId, s.daysTrained, s.state])).toEqual([[ana.id, 3, "left"]]);
  });
});

describe("devolver puntos en una temporada cerrada", () => {
  it("si quien vuelve no superaba a la cuenta eliminada, ella conserva su premio", async () => {
    const { ana, beto, cat, group, both } = await setup();
    const season = await makeSeason(group.id, cat.id, both, { end: "2026-11-08", bonus: 50 });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    const mine = (await getSeasonStandings(season.id))[0];
    await disqualifyInClosedSeason({ seasonId: season.id, userId: beto.id, byId: ana.id, now: NOW });
    await closeAccount(ana.id, NOW);
    await detachScores(ana.id);
    await prisma.activity.deleteMany({ where: { userId: ana.id } });

    await undoDisqualification({ seasonId: season.id, userId: beto.id, now: NOW });
    expect((await getSeasonStandings(season.id)).map((s) => [s.userId, s.rank, s.points])).toEqual([[ana.id, 1, mine.points], [beto.id, 2, expect.any(Number)]]);
    expect(await prisma.seasonAwardWinner.findMany({ select: { userId: true } })).toEqual([{ userId: ana.id }]);
  });

  it("si quien vuelve la superaba, la cuenta eliminada pierde el premio que había heredado, con sus puntos", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const cat = await makeCategory();
    const group = await makeGroup("G", [beto.id, ana.id]);
    await train(ana.id, cat.id, MONDAY, 1);
    await train(beto.id, cat.id, MONDAY, 3);
    const season = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-08", bonus: 50 });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    const own = (await getSeasonStandings(season.id)).find((s) => s.userId === ana.id)!.points;
    await disqualifyInClosedSeason({ seasonId: season.id, userId: beto.id, byId: ana.id, now: NOW });
    expect((await getSeasonStandings(season.id)).map((s) => [s.userId, s.points])).toEqual([[ana.id, own + 50]]);
    expect(await deleteAccount(ana.id)).toBe(true);

    await undoDisqualification({ seasonId: season.id, userId: beto.id, now: NOW });
    expect(await prisma.seasonAwardWinner.findMany({ select: { userId: true } })).toEqual([{ userId: beto.id }]);
    expect((await getSeasonStandings(season.id)).map((s) => [s.userId, s.rank, s.points])).toEqual([[beto.id, 1, expect.any(Number)], [ana.id, 2, own]]);
  });

  it("si se los devuelven a la cuenta eliminada, recupera puesto y premio en esa temporada, y nada más", async () => {
    const { ana, beto, cat, group, both } = await setup();
    const closed = await makeSeason(group.id, cat.id, both, { end: "2026-11-08", bonus: 50 });
    const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await finalizeSeason(closed.id, { publish: true, now: NOW });
    await recomputeSeason(open.id, { now: NOW });
    const result = async () => ({
      table: await prisma.seasonStanding.findMany({ where: { seasonId: closed.id }, orderBy: { userId: "asc" } }),
      winners: await prisma.seasonAwardWinner.findMany({ select: { userId: true, value: true } }),
    });
    const before = await result();
    expect(before.winners.map((w) => w.userId)).toEqual([ana.id]);
    await disqualifyInClosedSeason({ seasonId: closed.id, userId: ana.id, byId: beto.id, now: NOW });
    expect(await deleteAccount(ana.id)).toBe(true);
    const account = () => prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    const membership = () => prisma.groupMember.findUniqueOrThrow({ where: { groupId_userId: { groupId: group.id, userId: ana.id } } });
    const gone = { account: await account(), membership: await membership(), open: await getInactiveStandings(open.id) };

    await undoDisqualification({ seasonId: closed.id, userId: ana.id, now: NOW });
    expect(await result()).toEqual(before);

    // No la reactiva: la cuenta, su salida del grupo y su foto en la que sigue no cambian, tampoco al recalcular.
    await recomputeSeason(open.id, { now: NOW });
    expect({ account: await account(), membership: await membership(), open: await getInactiveStandings(open.id) }).toEqual(gone);
    expect(gone.account).toMatchObject({ isActive: false, deletedAt: NOW, name: null });
    expect(gone.membership.leftAt).toEqual(NOW);
    expect(gone.open.map((s) => [s.userId, s.state])).toEqual([[ana.id, "left"]]);
    expect((await getSeasonStandings(open.id)).map((s) => s.userId)).toEqual([beto.id]);
    const next = await makeSeason(group.id, cat.id, [], { end: "2026-11-15" });
    await recomputeSeason(next.id, { now: NOW });
    expect((await prisma.seasonMember.findMany({ where: { seasonId: next.id }, select: { userId: true } })).map((m) => m.userId)).toEqual([beto.id]);

    const view = await standingsView({ seasonId: closed.id, viewerId: beto.id, now: NOW });
    expect(view.rows.find((r) => r.userId === ana.id)).toMatchObject({ hasProfile: false, rank: 1, who: { name: "Cuenta eliminada", photoUrl: null } });

    // Y si después se reabre, queda como foto.
    await reopenSeason(closed.id, { now: NOW });
    expect((await getInactiveStandings(closed.id)).map((s) => [s.userId, s.state])).toEqual([[ana.id, "left"]]);
  });

  it("si la habían expulsado por trampa de una que sigue, vuelve como foto y no compite", async () => {
    const { ana, beto, cat, group, both } = await setup();
    const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
    await recomputeSeason(open.id, { now: NOW });
    await kickMember(beto.id, group.id, ana.id, { disqualify: true, now: NOW });
    expect(await deleteAccount(ana.id)).toBe(true);
    await undoDisqualification({ seasonId: open.id, userId: ana.id, now: NOW });
    expect((await getSeasonStandings(open.id)).map((s) => s.userId)).toEqual([beto.id]);
    expect((await getInactiveStandings(open.id)).map((s) => [s.userId, s.state, s.daysTrained])).toEqual([[ana.id, "left", 3]]);
  });

  it.each([
    ["lo recupera si la cuenta borrada lo había heredado", 1],
    ["lo comparte si empataban", 3],
  ])("quien recupera los puntos: %s", async (_, anaDays) => {
    const [ana, beto, caro] = [await makeUser("Ana"), await makeUser("Beto"), await makeUser("Caro")];
    const cat = await makeCategory();
    const all = [ana.id, beto.id, caro.id];
    const group = await makeGroup("G", [beto.id, ana.id, caro.id]);
    await train(ana.id, cat.id, MONDAY, anaDays);
    await train(beto.id, cat.id, MONDAY, 3);
    await train(caro.id, cat.id, MONDAY, 1);
    const season = await makeSeason(group.id, cat.id, all, { end: "2026-11-08", bonus: 50 });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    const table = () => prisma.seasonStanding.findMany({ where: { seasonId: season.id }, orderBy: { userId: "asc" } });
    const winners = async () => (await prisma.seasonAwardWinner.findMany({ select: { userId: true, value: true } })).sort((a, b) => a.userId.localeCompare(b.userId));
    const before = { table: await table(), winners: await winners() };
    expect(before.winners.some((w) => w.userId === beto.id)).toBe(true);

    await disqualifyInClosedSeason({ seasonId: season.id, userId: beto.id, byId: caro.id, now: NOW });
    expect((await winners()).some((w) => w.userId === ana.id)).toBe(true);
    await closeAccount(ana.id, NOW);
    await detachScores(ana.id);
    await prisma.activity.deleteMany({ where: { userId: ana.id } });
    const change = await undoDisqualification({ seasonId: season.id, userId: beto.id, now: NOW });

    // Vuelve todo a como estaba al cerrar: la tabla entera y los ganadores.
    expect({ table: await table(), winners: await winners() }).toEqual(before);
    expect(change.after.map((r) => r.name).sort()).toEqual(["Beto", "Caro", "Cuenta eliminada"]);
  });
});

describe("reabrir una temporada con una cuenta eliminada", () => {
  it("queda como foto, sin los puntos de premios, y no la vuelve a contar al cerrar", async () => {
    const { ana, beto, cat, group, both } = await setup();
    const season = await makeSeason(group.id, cat.id, both, { end: "2026-11-08", bonus: 50 });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    const closed = (await getSeasonStandings(season.id))[0];
    expect(closed).toMatchObject({ userId: ana.id, rank: 1 });
    await closeAccount(ana.id, NOW);
    await detachScores(ana.id);
    await prisma.activity.deleteMany({ where: { userId: ana.id } });

    await reopenSeason(season.id, { now: NOW });
    expect((await getSeasonStandings(season.id)).map((s) => [s.userId, s.rank])).toEqual([[beto.id, 1]]);
    expect((await getInactiveStandings(season.id)).map((s) => [s.userId, s.points, s.daysTrained, s.state])).toEqual([[ana.id, closed.points - 50, 3, "left"]]);

    await finalizeSeason(season.id, { publish: true, now: NOW });
    expect(await prisma.seasonAwardWinner.count({ where: { userId: ana.id } })).toBe(0);
    expect((await getInactiveStandings(season.id)).map((s) => [s.userId, s.points])).toEqual([[ana.id, closed.points - 50]]);
  });

  it("a quien estaba descalificado lo deja descalificado", async () => {
    const { ana, cat, group, both } = await setup();
    const season = await makeSeason(group.id, cat.id, both, { end: "2026-11-08" });
    await recomputeSeason(season.id, { force: true, now: NOW });
    await prisma.seasonMember.updateMany({ where: { userId: ana.id }, data: { disqualifiedAt: NOW } });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    await closeAccount(ana.id, NOW);
    await detachScores(ana.id);
    await prisma.activity.deleteMany({ where: { userId: ana.id } });
    await reopenSeason(season.id, { now: NOW });
    expect(await prisma.seasonMember.findFirstOrThrow({ where: { seasonId: season.id, userId: ana.id } })).toMatchObject({ disqualifiedAt: NOW });
    expect((await getInactiveStandings(season.id)).map((s) => [s.userId, s.state, s.points])).toEqual([[ana.id, "disqualified", 0]]);

    // Si después le devuelven los puntos, queda como foto: no vuelve a competir ni gana "El Fantasma" con cero días.
    await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "ghost" } });
    await undoDisqualification({ seasonId: season.id, userId: ana.id, now: NOW });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    expect((await getInactiveStandings(season.id)).map((s) => [s.userId, s.state])).toEqual([[ana.id, "left"]]);
    expect(await prisma.seasonAwardWinner.count({ where: { userId: ana.id } })).toBe(0);
  });

  it("no toca a quien tiene su cuenta", async () => {
    const { cat, group, both } = await setup();
    const season = await makeSeason(group.id, cat.id, both, { end: "2026-11-08" });
    await finalizeSeason(season.id, { publish: true, now: NOW });
    await reopenSeason(season.id, { now: NOW });
    expect(await prisma.seasonMember.count({ where: { seasonId: season.id, leftAt: null } })).toBe(2);
    expect(await getInactiveStandings(season.id)).toEqual([]);
  });
});
