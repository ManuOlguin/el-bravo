import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { disqualifyInClosedSeason, undoDisqualification } from "./disqualify";
import { getInactiveStandings, getSeasonStandings } from "./queries";
import { finalizeSeason, recomputeSeason } from "./recompute";

const TZ = "America/Argentina/Buenos_Aires";
const AFTER = zonedToUtc("2026-10-01", "12:00", TZ);

async function seed(o: { award?: boolean; awards?: { awardType: string; bonusPoints: number }[]; slug?: string; tres?: string[]; finalize?: boolean; dos?: string[] } = {}) {
  const mk = (name: string) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", name } });
  const [uno, dos, tres] = [await mk("Uno"), await mk("Dos"), await mk("Tres")];
  const gym = await prisma.activityCategory.create({ data: { slug: o.slug ?? "gym", name: "Gym" } });
  const g = await prisma.group.create({ data: { name: "G", timezone: TZ } });
  const s = await prisma.season.create({
    data: {
      groupId: g.id, name: "S", resultsReveal: "manual", startDate: localDateToDbDate("2026-09-07"), endDate: localDateToDbDate("2026-09-27"),
      members: { create: [uno, dos, tres].map((u) => ({ userId: u.id })) },
      categories: { create: [{ activityCategoryId: gym.id, weight: 1 }] },
      awards: { create: o.award === false ? [] : (o.awards ?? [{ awardType: "most_days", bonusPoints: 10 }]) },
    },
  });
  const train = (userId: string, dates: string[], createdAt = zonedToUtc("2026-09-28", "12:00", TZ)) =>
    prisma.activity.createMany({ data: dates.map((d) => ({ userId, activityCategoryId: gym.id, startedAt: zonedToUtc(d, "18:00", TZ), durationMinutes: 45, createdAt })) });
  await train(uno.id, ["2026-09-07", "2026-09-08", "2026-09-09"]); // 89
  await train(dos.id, o.dos ?? ["2026-09-07"]); // 23
  await train(tres.id, o.tres ?? ["2026-09-07", "2026-09-08"]); // 46
  if (o.finalize === false) await recomputeSeason(s.id, { now: AFTER });
  else await finalizeSeason(s.id, { publish: true, now: AFTER });
  return { uno, dos, tres, s, train };
}
const table = async (id: string) => (await getSeasonStandings(id)).map((r) => [r.name, r.rank, r.points]);
const winners = async () => (await prisma.seasonAwardWinner.findMany({ orderBy: { userId: "asc" } })).map((w) => w.userId);

describe("descalificar con la temporada cerrada", () => {
  beforeEach(resetDb);

  it("sin puntos ni premio; el premio pasa a quien sigue, y revertir deja todo como estaba", async () => {
    const { uno, dos, tres, s } = await seed();
    const start = [["Uno", 1, 99], ["Tres", 2, 46], ["Dos", 3, 23]];
    expect(await table(s.id)).toEqual(start);
    const published = (await prisma.season.findUniqueOrThrow({ where: { id: s.id } })).resultsPublishedAt;

    const r = await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    expect(await table(s.id)).toEqual([["Tres", 1, 56], ["Dos", 2, 23]]); // 46 + 10
    expect((await getInactiveStandings(s.id)).map((x) => [x.name, x.points, x.state])).toEqual([["Uno", 0, "disqualified"]]);
    expect(await winners()).toEqual([tres.id]);
    expect(r.after.map((x) => [x.name, x.rank, x.points])).toEqual([["Tres", 1, 56], ["Dos", 2, 23], ["Uno", null, 0]]);
    const after = await prisma.season.findUniqueOrThrow({ where: { id: s.id } });
    expect([after.finalizedAt, after.resultsPublishedAt]).toEqual([AFTER, published]);

    await undoDisqualification({ seasonId: s.id, userId: uno.id, now: AFTER });
    expect(await table(s.id)).toEqual(start);
    expect(await winners()).toEqual([uno.id]);
    expect(await prisma.scoreEntry.count({ where: { seasonId: s.id, kind: "award" } })).toBe(1);
  });

  it("la vista previa da el mismo resultado y no escribe", async () => {
    const { uno, dos, s } = await seed();
    const preview = await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER, dryRun: true });
    expect(await table(s.id)).toEqual([["Uno", 1, 99], ["Tres", 2, 46], ["Dos", 3, 23]]);
    expect(await winners()).toEqual([uno.id]);
    expect(await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER })).toEqual(preview);
  });

  it("no relee los entrenamientos de los demás", async () => {
    const { uno, dos, s, train } = await seed({ award: false });
    await train(dos.id, ["2026-09-10", "2026-09-11"]); // cargados después del cierre
    await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    expect(await table(s.id)).toEqual([["Tres", 1, 46], ["Dos", 2, 23]]);
  });

  it("premio compartido: quien lo ganó con ella lo conserva", async () => {
    const { uno, dos, s } = await seed({ dos: ["2026-09-07", "2026-09-08", "2026-09-09"] }); // empate en 3 días
    expect((await winners()).sort()).toEqual([uno.id, dos.id].sort());
    await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    expect(await winners()).toEqual([dos.id]);
    expect(await table(s.id)).toEqual([["Dos", 1, 99], ["Tres", 2, 46]]);
  });

  describe("lo cargado o borrado después del cierre no mueve premios", () => {
    const LATER = zonedToUtc("2026-10-05", "12:00", TZ);
    const THREE = ["2026-09-07", "2026-09-08", "2026-09-09"];
    const drop = (userId: string) => prisma.activity.deleteMany({ where: { userId } });

    it("compartido, y quien lo comparte borró entrenamientos: al devolver, los dos lo tienen como antes", async () => {
      const { uno, dos, s } = await seed({ dos: THREE });
      const start = await table(s.id);
      expect(start.map((r) => r[2])).toEqual([99, 99, 46]);
      await drop(uno.id);
      const annulled = await disqualifyInClosedSeason({ seasonId: s.id, userId: dos.id, byId: uno.id, now: LATER });
      expect(await table(s.id)).toEqual([["Uno", 1, 99], ["Tres", 2, 46]]);
      expect(annulled.awards).toEqual([{ name: "El más constante", winners: [{ userId: uno.id, name: "Uno" }] }]);
      await undoDisqualification({ seasonId: s.id, userId: dos.id, now: LATER });
      expect(await table(s.id)).toEqual(start);
      expect((await winners()).sort()).toEqual([uno.id, dos.id].sort());
      expect(await prisma.scoreEntry.count({ where: { seasonId: s.id, kind: "award" } })).toBe(2);
    });

    it("única ganadora: pasa a quien seguía al cerrar, no a quien cargó después; y vuelve aunque ella haya borrado", async () => {
      const { uno, dos, tres, s, train } = await seed();
      const start = await table(s.id);
      await train(dos.id, ["2026-09-10", "2026-09-11", "2026-09-12", "2026-09-13"], LATER);
      await drop(uno.id);
      await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: LATER });
      expect(await table(s.id)).toEqual([["Tres", 1, 56], ["Dos", 2, 23]]);
      expect(await winners()).toEqual([tres.id]);
      await undoDisqualification({ seasonId: s.id, userId: uno.id, now: LATER });
      expect(await winners()).toEqual([uno.id]);
      expect(await table(s.id)).toEqual(start);
    });

    it("un premio que no se guarda en la tabla queda sin ganador, y la vista previa lo dice; al devolver, vuelve", async () => {
      const { uno, dos, s } = await seed({ slug: "strength", awards: [{ awardType: "gym_rat", bonusPoints: 10 }, { awardType: "weekend", bonusPoints: 0 }], dos: ["2026-09-07"] });
      const start = await table(s.id);
      expect(start[0]).toEqual(["Uno", 1, 99]);
      const go = { seasonId: s.id, userId: uno.id, byId: dos.id, now: LATER };
      const preview = await disqualifyInClosedSeason({ ...go, dryRun: true });
      expect(preview.awards).toEqual([{ name: "Rata de Gimnasio", winners: [] }]);
      await disqualifyInClosedSeason(go);
      expect(await table(s.id)).toEqual([["Tres", 1, 46], ["Dos", 2, 23]]);
      expect(await winners()).toEqual([]);
      await undoDisqualification(go);
      expect(await table(s.id)).toEqual(start);
      expect(await winners()).toEqual([uno.id]);
    });

    it("dos anulaciones y vuelta en otro orden: cada premio termina en quien lo ganó", async () => {
      const { uno, tres, dos, s } = await seed();
      const start = await table(s.id);
      const go = { seasonId: s.id, byId: dos.id, now: LATER };
      await disqualifyInClosedSeason({ ...go, userId: uno.id });
      await disqualifyInClosedSeason({ ...go, userId: tres.id });
      expect(await table(s.id)).toEqual([["Dos", 1, 33]]);
      await undoDisqualification({ seasonId: s.id, userId: uno.id, now: LATER });
      expect(await table(s.id)).toEqual([["Uno", 1, 99], ["Dos", 2, 23]]);
      await undoDisqualification({ seasonId: s.id, userId: tres.id, now: LATER });
      expect(await table(s.id)).toEqual(start);
      expect(await prisma.scoreEntry.count({ where: { seasonId: s.id, kind: "award" } })).toBe(1);
    });

    it("descalificada antes del cierre: al devolverle, gana con lo que tenía cargado al cerrar", async () => {
      const { uno, dos, tres, s, train } = await seed({ finalize: false, slug: "strength", awards: [{ awardType: "most_days", bonusPoints: 10 }, { awardType: "gym_rat", bonusPoints: 5 }] });
      await disqualifyInClosedSeason({ seasonId: s.id, userId: dos.id, byId: uno.id, now: zonedToUtc("2026-09-29", "12:00", TZ) });
      await finalizeSeason(s.id, { publish: true, now: AFTER });
      await train(dos.id, ["2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11"], LATER); // con esto ganaría los dos
      await undoDisqualification({ seasonId: s.id, userId: dos.id, now: LATER });
      expect(await table(s.id)).toEqual([["Uno", 1, 104], ["Tres", 2, 46], ["Dos", 3, 23]]);

      await disqualifyInClosedSeason({ seasonId: s.id, userId: tres.id, byId: uno.id, now: LATER });
      await undoDisqualification({ seasonId: s.id, userId: tres.id, now: LATER });
      expect(await table(s.id)).toEqual([["Uno", 1, 104], ["Tres", 2, 46], ["Dos", 3, 23]]);
    });

    it("descalificada antes del cierre y con más que nadie: al devolverle, los premios son suyos", async () => {
      const { uno, dos, s } = await seed({ finalize: false, slug: "strength", awards: [{ awardType: "most_days", bonusPoints: 10 }, { awardType: "gym_rat", bonusPoints: 5 }] });
      await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: zonedToUtc("2026-09-29", "12:00", TZ) });
      await finalizeSeason(s.id, { publish: true, now: AFTER });
      expect(await table(s.id)).toEqual([["Tres", 1, 61], ["Dos", 2, 23]]);
      const preview = await undoDisqualification({ seasonId: s.id, userId: uno.id, now: LATER, dryRun: true });
      expect(await table(s.id)).toEqual([["Tres", 1, 61], ["Dos", 2, 23]]);
      expect(preview.awards.map((a) => [a.name, a.winners.map((w) => w.name)]).sort()).toEqual([["El más constante", ["Uno"]], ["Rata de Gimnasio", ["Uno"]]]);
      expect(await undoDisqualification({ seasonId: s.id, userId: uno.id, now: LATER })).toEqual(preview);
      expect(await table(s.id)).toEqual([["Uno", 1, 104], ["Tres", 2, 46], ["Dos", 3, 23]]);
    });

    it("El Fantasma: vuelve a quien menos entrenó, sin puntos", async () => {
      const { uno, dos, tres, s } = await seed({ awards: [{ awardType: "ghost", bonusPoints: 50 }] });
      expect(await winners()).toEqual([dos.id]);
      await disqualifyInClosedSeason({ seasonId: s.id, userId: dos.id, byId: uno.id, now: LATER });
      expect(await winners()).toEqual([tres.id]);
      await undoDisqualification({ seasonId: s.id, userId: dos.id, now: LATER });
      expect(await winners()).toEqual([dos.id]);
      expect(await table(s.id)).toEqual([["Uno", 1, 89], ["Tres", 2, 46], ["Dos", 3, 23]]);
    });
  });

  it("se fue y estaba descalificada: al devolverle queda como «Se fue», sin premios", async () => {
    const { uno, dos, tres, s } = await seed();
    await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    await prisma.seasonMember.updateMany({ where: { seasonId: s.id, userId: uno.id }, data: { leftAt: AFTER } });
    await undoDisqualification({ seasonId: s.id, userId: uno.id, now: AFTER });
    expect((await getInactiveStandings(s.id)).map((r) => [r.name, r.points, r.state])).toEqual([["Uno", 89, "left"]]);
    expect(await winners()).toEqual([tres.id]);
    expect(await table(s.id)).toEqual([["Tres", 1, 56], ["Dos", 2, 23]]);
  });

  it("sin fila en la tabla: anular y devolver la rehacen", async () => {
    const { uno, dos, s } = await seed({ award: false });
    await prisma.scoreEntry.deleteMany({ where: { userId: uno.id } });
    await prisma.seasonStanding.deleteMany({ where: { userId: uno.id } });
    await prisma.seasonMember.updateMany({ where: { userId: uno.id }, data: { disqualifiedAt: AFTER } });
    await undoDisqualification({ seasonId: s.id, userId: uno.id, now: AFTER });
    expect(await table(s.id)).toEqual([["Uno", 1, 89], ["Tres", 2, 46], ["Dos", 3, 23]]);
    await prisma.scoreEntry.deleteMany({ where: { userId: uno.id } });
    await prisma.seasonStanding.deleteMany({ where: { userId: uno.id } });
    await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    expect((await getInactiveStandings(s.id)).map((r) => [r.name, r.points, r.state])).toEqual([["Uno", 0, "disqualified"]]);
  });

  it("terminada sin cerrar: queda afuera del cierre posterior", async () => {
    const { uno, dos, tres, s } = await seed({ finalize: false });
    await disqualifyInClosedSeason({ seasonId: s.id, userId: uno.id, byId: dos.id, now: AFTER });
    await finalizeSeason(s.id, { publish: false, now: AFTER });
    expect(await table(s.id)).toEqual([["Tres", 1, 56], ["Dos", 2, 23]]);
    expect(await winners()).toEqual([tres.id]);
  });

  it("errores: en juego, repetida, y revertir a quien no está descalificado", async () => {
    const { uno, dos, s } = await seed({ finalize: false });
    const p = { seasonId: s.id, userId: uno.id, byId: dos.id };
    await expect(disqualifyInClosedSeason({ ...p, now: zonedToUtc("2026-09-16", "12:00", TZ) })).rejects.toMatchObject({ userMessage: "La temporada sigue en juego. Para anular sus puntos, expulsá a la persona del grupo." });
    await expect(undoDisqualification({ ...p, now: AFTER })).rejects.toMatchObject({ userMessage: "Esa persona no está descalificada." });
    await disqualifyInClosedSeason({ ...p, now: AFTER });
    await expect(disqualifyInClosedSeason({ ...p, now: AFTER })).rejects.toMatchObject({ userMessage: "Esa persona ya está descalificada." });
  });
});

describe("revertir a quien salió del grupo por trampa", () => {
  beforeEach(resetDb);
  it("vuelve como 'Se fue', con la suma de sus líneas", async () => {
    const { uno, s } = await seed({ finalize: false });
    await prisma.seasonMember.update({ where: { seasonId_userId: { seasonId: s.id, userId: uno.id } }, data: { leftAt: AFTER, disqualifiedAt: AFTER } });
    await recomputeSeason(s.id, { now: AFTER });
    await undoDisqualification({ seasonId: s.id, userId: uno.id, now: AFTER });
    expect((await getInactiveStandings(s.id)).map((r) => [r.name, r.points, r.state])).toEqual([["Uno", 89, "left"]]);
  });
});
