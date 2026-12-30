import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/notifications", async (orig) => ({
  ...(await orig<typeof import("@/src/server/notifications")>()),
  notify: vi.fn(async () => []),
}));

import { notify } from "@/src/server/notifications";
import { disqualifyInClosedSeason, undoDisqualification } from "@/src/server/scoring/disqualify";
import { finalizeSeason, recomputeSeason, recomputeSeasonsForChange, reopenSeason } from "@/src/server/scoring/recompute";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { addMember, deleteGroup, kickMember, leaveGroup, setMemberRole, transferGroupOwnership } from "./membership";

const TZ = "America/Argentina/Buenos_Aires";
const DURING = zonedToUtc("2026-09-16", "12:00", TZ); // miércoles de la semana 2
const WEEK3 = zonedToUtc("2026-09-21", "12:00", TZ);
const AFTER = zonedToUtc("2026-10-01", "12:00", TZ);

async function seed() {
  const mk = (name: string) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", name } });
  const [ana, beto, caro, dani] = [await mk("Ana"), await mk("Beto"), await mk("Caro"), await mk("Dani")];
  const gym = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gym" } });
  const at = (d: string) => new Date(`${d}T12:00:00Z`);
  const group = await prisma.group.create({
    data: {
      name: "Los Bravos", timezone: TZ, ownerId: ana.id,
      members: {
        create: [
          { userId: ana.id, role: "admin", joinedAt: at("2026-01-01") },
          { userId: beto.id, role: "member", joinedAt: at("2026-01-02") },
          { userId: caro.id, role: "admin", joinedAt: at("2026-01-03") },
        ],
      },
    },
  });
  const season = await prisma.season.create({
    data: {
      groupId: group.id, name: "Primavera", startDate: localDateToDbDate("2026-09-07"), endDate: localDateToDbDate("2026-09-27"),
      categories: { create: [{ activityCategoryId: gym.id, weight: 1 }] },
    },
  });
  const train = (userId: string, ...dates: string[]) =>
    prisma.activity.createMany({ data: dates.map((d) => ({ userId, activityCategoryId: gym.id, startedAt: zonedToUtc(d, "18:00", TZ), durationMinutes: 45 })) });
  await train(ana.id, "2026-09-07"); // 23
  await train(beto.id, "2026-09-07", "2026-09-08", "2026-09-09"); // 89
  await train(caro.id, "2026-09-07", "2026-09-08"); // 46
  await recomputeSeason(season.id, { now: DURING });
  return { ana, beto, caro, dani, group, season, train };
}
const table = async (id: string) => (await getSeasonStandings(id)).map((r) => [r.name, r.rank, r.points]);
const out = async (id: string) => (await getInactiveStandings(id)).map((r) => [r.name, r.points, r.state]);

/** Entrena ese día y recalcula como al guardar. */
async function trains(userId: string, date: string, now: Date) {
  const { id: activityCategoryId } = await prisma.activityCategory.findFirstOrThrow();
  const a = await prisma.activity.create({ data: { userId, activityCategoryId, startedAt: zonedToUtc(date, "08:00", TZ), durationMinutes: 45 } });
  return recomputeSeasonsForChange({ userId, before: null, after: a }, { now });
}

beforeEach(async () => {
  await resetDb();
  vi.mocked(notify).mockClear();
});

describe("entrar", () => {
  it("entrar al grupo es entrar a la temporada, con lo entrenado antes de llegar", async () => {
    const { dani, group, season, train } = await seed();
    await train(dani.id, "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-14"); // 89 + 23 + 2 de racha activa
    await addMember(group.id, dani.id, { allowRemoved: false, now: DURING });
    expect(await table(season.id)).toEqual([["Dani", 1, 114], ["Beto", 2, 89], ["Caro", 3, 46], ["Ana", 4, 23]]);
  });

  it("en el grupo y sin fila en la temporada: entra con su propio entrenamiento, y ve lo que sumó", async () => {
    const { dani, group, season } = await seed();
    const before = await table(season.id);
    await prisma.groupMember.create({ data: { groupId: group.id, userId: dani.id, role: "member" } }); // como lo dejaba el código anterior
    expect(await table(season.id)).toEqual(before);
    expect(await trains(dani.id, "2026-09-16", DURING)).toMatchObject([
      { seasonId: season.id, groupName: "Los Bravos", activityPoints: 23, totalBefore: 0, totalAfter: 23, rankBefore: null, rankAfter: 3 },
    ]);
    const after = await table(season.id);
    expect(after.filter((r) => r[0] !== "Dani")).toEqual(before);
    expect(after.find((r) => r[0] === "Dani")).toEqual(["Dani", 3, 23]);
  });

  it("volvió al grupo y su recálculo falló: también entra con su entrenamiento. Un descalificado, no", async () => {
    const { ana, beto, caro, group, season } = await seed();
    await leaveGroup(beto.id, group.id, { now: DURING });
    await kickMember(ana.id, group.id, caro.id, { disqualify: true, now: DURING });
    await prisma.groupMember.updateMany({ where: { groupId: group.id }, data: { leftAt: null, status: "accepted" } });
    expect(await trains(caro.id, "2026-09-16", DURING)).toEqual([]);
    expect(await trains(beto.id, "2026-09-16", DURING)).toMatchObject([{ totalBefore: 89, totalAfter: 114, rankBefore: null, rankAfter: 1 }]);
    expect(await out(season.id)).toEqual([["Caro", 0, "disqualified"]]);
  });

  it("entró después del final: un entrenamiento de esas fechas no lo suma", async () => {
    const { dani, group, season } = await seed();
    await addMember(group.id, dani.id, { allowRemoved: false, now: AFTER });
    expect(await trains(dani.id, "2026-09-25", AFTER)).toEqual([]);
    expect(await prisma.seasonMember.count({ where: { seasonId: season.id, userId: dani.id } })).toBe(0);
  });

  it("entrar después del final no suma a la temporada terminada", async () => {
    const { dani, group, season } = await seed();
    await addMember(group.id, dani.id, { allowRemoved: false, now: AFTER });
    expect(await prisma.seasonMember.count({ where: { seasonId: season.id, userId: dani.id } })).toBe(0);
  });
});

describe("salir", () => {
  it("queda al final con sus puntos; al volver recupera todo, incluido lo que entrenó afuera", async () => {
    const { beto, group, season, train } = await seed();
    expect(await leaveGroup(beto.id, group.id, { now: DURING })).toEqual({ deleted: false, groupName: "Los Bravos", newOwner: null });
    expect(await table(season.id)).toEqual([["Caro", 1, 46], ["Ana", 2, 23]]);
    expect(await out(season.id)).toEqual([["Beto", 89, "left"]]);
    await train(beto.id, "2026-09-14", "2026-09-15", "2026-09-16");
    await recomputeSeason(season.id, { now: WEEK3 });
    expect(await out(season.id)).toEqual([["Beto", 89, "left"]]);
    await addMember(group.id, beto.id, { allowRemoved: false, now: WEEK3 });
    expect(await out(season.id)).toEqual([]);
    expect((await table(season.id))[0]).toEqual(["Beto", 1, 185]);
  });

  it("después del final no cambia nada", async () => {
    const { beto, group, season } = await seed();
    const before = await table(season.id);
    await leaveGroup(beto.id, group.id, { now: AFTER });
    expect(await table(season.id)).toEqual(before);
    expect(await out(season.id)).toEqual([]);
  });

  it("si se va el dueño, pasa al admin más antiguo aunque haya un miembro anterior", async () => {
    const { ana, caro, group } = await seed();
    expect(await leaveGroup(ana.id, group.id, { now: DURING })).toMatchObject({ newOwner: { id: caro.id, name: "Caro" } });
    expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).ownerId).toBe(caro.id);
    expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({ type: "group_owner_changed", actorId: ana.id, data: { newOwnerId: caro.id } });
  });

  it("si mientras tanto quedó solo, no se borra el grupo sin que lo sepa", async () => {
    const { ana, beto, caro, group } = await seed();
    await leaveGroup(beto.id, group.id, { now: DURING });
    await leaveGroup(caro.id, group.id, { now: DURING });
    await expect(leaveGroup(ana.id, group.id, { successorId: caro.id, now: DURING })).rejects.toMatchObject({ userMessage: "Esa persona ya no está en el grupo. Elegí a otra." });
    expect(await leaveGroup(ana.id, group.id, { now: DURING })).toMatchObject({ deleted: true });
    expect(await prisma.group.count()).toBe(0);
  });

  it("puede elegir a otra persona, que queda admin; si ya no está, no se nombra a nadie", async () => {
    const { ana, beto, dani, group } = await seed();
    await expect(leaveGroup(ana.id, group.id, { successorId: dani.id, now: DURING })).rejects.toMatchObject({ userMessage: "Esa persona ya no está en el grupo. Elegí a otra." });
    expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).ownerId).toBe(ana.id);
    await leaveGroup(ana.id, group.id, { successorId: beto.id, now: DURING });
    expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).ownerId).toBe(beto.id);
    expect((await prisma.groupMember.findUniqueOrThrow({ where: { groupId_userId: { groupId: group.id, userId: beto.id } } })).role).toBe("admin");
  });
});

describe("sacar", () => {
  it("sin trampa queda 'Se fue'; por trampa, 'Descalificado' y al volver sigue descalificado", async () => {
    const { ana, beto, caro, group, season } = await seed();
    await kickMember(ana.id, group.id, caro.id, { now: DURING });
    await kickMember(ana.id, group.id, beto.id, { disqualify: true, now: DURING });
    expect(await table(season.id)).toEqual([["Ana", 1, 23]]);
    expect(await out(season.id)).toEqual([["Caro", 46, "left"], ["Beto", 0, "disqualified"]]);
    await addMember(group.id, beto.id, { allowRemoved: true, now: DURING });
    expect(await table(season.id)).toEqual([["Ana", 1, 23]]);
    expect(await out(season.id)).toEqual([["Caro", 46, "left"], ["Beto", 0, "disqualified"]]);
  });

  it("matriz: a un admin solo lo saca el dueño; al dueño, nadie", async () => {
    const { ana, beto, caro, group } = await seed();
    await prisma.groupMember.update({ where: { groupId_userId: { groupId: group.id, userId: beto.id } }, data: { role: "admin" } });
    await expect(kickMember(beto.id, group.id, caro.id, { now: DURING })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(kickMember(beto.id, group.id, ana.id, { now: DURING })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await kickMember(ana.id, group.id, caro.id, { now: DURING })).toMatchObject({ name: "Caro" });
  });

  it("sacar por trampa después del final no toca el resultado", async () => {
    const { ana, beto, group, season } = await seed();
    const before = await table(season.id);
    await kickMember(ana.id, group.id, beto.id, { disqualify: true, now: AFTER });
    expect(await table(season.id)).toEqual(before);
  });
});

describe("lo que no mueve la tabla", () => {
  it("nombrar o quitar un admin y pasar el grupo dejan los puntos y los puestos de todos como estaban", async () => {
    const { ana, beto, caro, group, season } = await seed();
    const before = await table(season.id);
    expect(before).toEqual([["Beto", 1, 89], ["Caro", 2, 46], ["Ana", 3, 23]]);
    await setMemberRole(ana.id, group.id, beto.id, "admin");
    await setMemberRole(ana.id, group.id, caro.id, "member");
    await transferGroupOwnership(ana.id, group.id, beto.id);
    expect(await table(season.id)).toEqual(before);
    expect(await out(season.id)).toEqual([]);
  });
});

describe("quien ya no está en el grupo no vuelve a competir", () => {
  it("cerrada antes de fecha, se van y se reabre: quedan como «Se fue», con lo que tenían y sin el premio", async () => {
    const { ana, beto, caro, dani, group, season, train } = await seed();
    await train(dani.id, "2026-09-07"); // 23
    await addMember(group.id, dani.id, { allowRemoved: false, now: DURING });
    await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "most_days", bonusPoints: 10 } });
    await finalizeSeason(season.id, { publish: false, now: DURING });
    expect((await table(season.id)).slice(0, 2)).toEqual([["Beto", 1, 99], ["Caro", 2, 46]]);
    await kickMember(ana.id, group.id, beto.id, { disqualify: true, now: DURING });
    await leaveGroup(dani.id, group.id, { now: DURING });
    await prisma.activity.deleteMany({ where: { userId: dani.id } }); // lo que borre después no le cambia la foto

    await reopenSeason(season.id, { now: DURING });
    const rest = [["Caro", 1, 46], ["Ana", 2, 23]];
    expect(await table(season.id)).toEqual(rest);
    expect(await out(season.id)).toEqual([["Beto", 89, "left"], ["Dani", 23, "left"]]);

    expect(await trains(beto.id, "2026-09-16", WEEK3)).toEqual([]);
    await recomputeSeason(season.id, { now: WEEK3 });
    expect(await table(season.id)).toEqual(rest);
    expect(await out(season.id)).toEqual([["Beto", 89, "left"], ["Dani", 23, "left"]]);

    // Expulsarlo ya no se puede: anular a propósito, sí, y también con la temporada en juego.
    await disqualifyInClosedSeason({ seasonId: season.id, userId: beto.id, byId: ana.id, now: WEEK3 });
    expect(await out(season.id)).toEqual([["Dani", 23, "left"], ["Beto", 0, "disqualified"]]);
    await expect(disqualifyInClosedSeason({ seasonId: season.id, userId: caro.id, byId: ana.id, now: WEEK3 })).rejects.toMatchObject({ userMessage: expect.stringContaining("sigue en juego") });
    await undoDisqualification({ seasonId: season.id, userId: beto.id, now: WEEK3 });
    expect(await out(season.id)).toEqual([["Beto", 89, "left"], ["Dani", 23, "left"]]);
    expect(await table(season.id)).toEqual(rest);
  });

  it("terminada sin cerrar, se va y se corre la fecha de fin: «Se fue», y no suma más", async () => {
    const { beto, group, season } = await seed();
    await leaveGroup(beto.id, group.id, { now: AFTER });
    expect(await table(season.id)).toEqual([["Beto", 1, 89], ["Caro", 2, 46], ["Ana", 3, 23]]); // terminada: el resultado no se mueve
    await prisma.season.update({ where: { id: season.id }, data: { endDate: localDateToDbDate("2026-10-11") } });
    expect(await trains(beto.id, "2026-10-01", AFTER)).toEqual([]);
    expect(await table(season.id)).toEqual([["Caro", 1, 46], ["Ana", 2, 23]]);
    expect(await out(season.id)).toEqual([["Beto", 89, "left"]]);
    expect(await prisma.seasonMember.findFirst({ where: { userId: beto.id }, select: { leftAt: true } })).toEqual({ leftAt: AFTER });
    // Si vuelve, compite con todo.
    await addMember(group.id, beto.id, { allowRemoved: false, now: AFTER });
    expect((await table(season.id))[0]).toEqual(["Beto", 1, 112]);
  });
});

describe("el dueño se revisa con el grupo bloqueado", () => {
  it("quien ya no es dueño no pasa el grupo ni lo borra, aunque la pantalla lo creyera dueño", async () => {
    const { ana, beto, caro, group } = await seed();
    await transferGroupOwnership(ana.id, group.id, caro.id);
    await expect(transferGroupOwnership(ana.id, group.id, beto.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deleteGroup(ana.id, group.id, "Los Bravos")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await prisma.group.findUnique({ where: { id: group.id }, select: { ownerId: true } })).toEqual({ ownerId: caro.id });
  });
});
