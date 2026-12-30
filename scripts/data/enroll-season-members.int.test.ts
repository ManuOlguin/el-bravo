import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { addDays, localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { disqualifyInClosedSeason, undoDisqualification } from "@/src/server/scoring/disqualify";
import { SEASON_AWARD_INFO } from "@/src/server/scoring/awards";
import { addMember, leaveGroup } from "@/src/server/groups/membership";
import { finalizeSeason, recomputeSeason, removeFromSeasons, settleStandings } from "@/src/server/scoring/recompute";
import { applyMembers, AUTO_ENROLL_WARNING, fingerprintMembers, planMembers, printMembers, restoreMembers, revertMembers, takeMembersSnapshot, type SeasonPlan } from "./enroll-season-members";

vi.mock("server-only", () => ({}));

const TZ = "America/Argentina/Buenos_Aires";
const START = "2026-12-07"; // lunes
const NOW = new Date("2026-12-23T15:00:00Z");
const at = (date: string, time = "12:00") => zonedToUtc(date, time, TZ);

let catId: string;
let groupId: string;
let seasonId: string;
let users: Record<"ana" | "beto" | "caro" | "dani" | "eva" | "fede" | "gabi", string>;

/** `n` entrenamientos de 45 min en días seguidos desde `from`, cargados en el momento. */
async function train(userId: string, from: string, n: number) {
  for (let i = 0; i < n; i++) {
    const startedAt = at(addDays(from, i), "18:00");
    await prisma.activity.create({ data: { userId, activityCategoryId: catId, startedAt, durationMinutes: 45, createdAt: startedAt } });
  }
}
const season = (name: string, start: string, end: string, extra: { finalizedAt?: Date } = {}) =>
  prisma.season.create({
    data: {
      groupId, name, startDate: localDateToDbDate(start), endDate: localDateToDbDate(end), ...extra,
      categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      members: { create: [{ userId: users.ana }] },
    },
  });
const state = async () => ({
  members: await prisma.seasonMember.findMany({ orderBy: [{ seasonId: "asc" }, { userId: "asc" }], select: { seasonId: true, userId: true, leftAt: true, disqualifiedAt: true } }),
  standings: await prisma.seasonStanding.findMany({ orderBy: [{ seasonId: "asc" }, { userId: "asc" }], select: { seasonId: true, userId: true, rank: true, points: true, state: true } }),
  entries: await prisma.scoreEntry.count(),
});
const run = async () => {
  const plan = await planMembers({ now: NOW });
  let saved: SeasonPlan[] = [];
  await applyMembers(plan, (x) => (saved = x));
  return { plan, saved };
};
const only = (plan: { seasons: SeasonPlan[] }) => plan.seasons.find((s) => s.seasonId === seasonId)!;

/**
 * ana compite · beto está en el grupo y nunca entró · caro salió de la temporada y sigue en el grupo ·
 * dani salió del grupo y volvió · eva se fue del grupo · fede se fue antes de que empezara · gabi, descalificada, volvió.
 */
beforeEach(async () => {
  await resetDb();
  const ids: string[] = [];
  for (const name of ["Ana", "Beto", "Caro", "Dani", "Eva", "Fede", "Gabi"]) {
    ids.push((await prisma.user.create({ data: { id: `u-${name.toLowerCase()}`, email: `${name}@x.com`, passwordHash: "x", name } })).id);
  }
  const [ana, beto, caro, dani, eva, fede, gabi] = ids;
  users = { ana, beto, caro, dani, eva, fede, gabi };
  catId = (await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } })).id;
  const joined = at("2026-11-01");
  groupId = (
    await prisma.group.create({
      data: {
        name: "Los Bravos", timezone: TZ,
        members: {
          create: [
            { userId: ana, role: "admin", joinedAt: joined },
            { userId: eva, role: "member", joinedAt: joined, leftAt: at("2026-12-16") },
            { userId: fede, role: "member", joinedAt: joined, leftAt: at("2026-12-01"), status: "removed" },
          ],
        },
      },
    })
  ).id;
  seasonId = (await season("Verano", START, "2027-01-31")).id;
  await prisma.seasonMember.createMany({
    data: [
      { seasonId, userId: caro, leftAt: at("2026-12-10") },
      { seasonId, userId: dani, leftAt: at("2026-12-12") },
      { seasonId, userId: eva, leftAt: at("2026-12-16") },
      { seasonId, userId: fede, leftAt: at("2026-12-01") },
      { seasonId, userId: gabi, leftAt: at("2026-12-12"), disqualifiedAt: at("2026-12-12") },
    ],
  });
  await train(ana, START, 2);
  await train(beto, START, 4);
  await train(caro, START, 1);
  await train(eva, START, 3);
  await train(eva, "2026-12-17", 3); // después de irse: no cuenta para la foto
  await train(gabi, START, 5);
  await recomputeSeason(seasonId, { now: NOW });
  // Entran al grupo después de recalcular: es como los deja el código viejo, que no los daba de alta en la temporada.
  await prisma.groupMember.createMany({
    data: [
      { groupId, userId: beto, role: "member", joinedAt: joined },
      { groupId, userId: caro, role: "member", joinedAt: joined },
      { groupId, userId: dani, role: "member", joinedAt: at("2026-12-20") },
      { groupId, userId: gabi, role: "member", joinedAt: at("2026-12-20") },
    ],
  });
});

describe("enroll-season-members", () => {
  /** Lo que la app muestra: los que compiten, y quienes ya no. */
  const table = async () => ({
    active: (await getSeasonStandings(seasonId)).map((r) => [r.userId, r.rank, r.points]),
    out: (await getInactiveStandings(seasonId)).map((r) => [r.userId, r.state, r.points]),
  });

  it("simular no escribe y dice quién entra, quién vuelve y si cambia el primer puesto", async () => {
    const before = await state();
    const plan = await planMembers({ now: NOW });
    expect(await state()).toEqual(before);
    const s = only(plan);
    expect(s.enter.map((e) => e.name)).toEqual(["Beto"]);
    expect(s.back.map((b) => [b.name, b.from])).toEqual([["Caro", "season"], ["Dani", "outside"]]);
    expect(s.snapshots.map((p) => p.name)).toEqual(["Eva", "Gabi"]); // Gabi, descalificada y sin fila; Fede se fue antes de que empezara
    expect(s.before.map((r) => r.name)).toEqual(["Ana"]);
    expect(s.after.map((r) => r.name)).toEqual(["Beto", "Ana", "Caro", "Dani"]);
    expect(s.leaderChanges).toBe(true);

    const lines: string[] = [];
    printMembers(plan, (l) => lines.push(l));
    expect(lines).toContain("  ATENCIÓN: cambia el primer puesto");
    expect(lines).toContain("  Entra: Beto");
    expect(lines.some((l) => l.startsWith('  Reaparece como "Se fue": Eva,'))).toBe(true);
    expect(lines.some((l) => l.includes("son reconstruidos"))).toBe(true);
    expect(lines).toContain("  Vuelve a competir: Caro (había salido de la temporada y sigue en el grupo)");
    expect(lines).toContain("  Vuelve a competir: Dani (salió del grupo y volvió)");
    expect(lines.some((l) => l.includes("2. Ana") && l.includes("antes 1.º"))).toBe(true);
  });

  it("lo que muestra es exactamente lo que queda, y se puede deshacer", async () => {
    const before = await state();
    const { plan, saved } = await run();
    const shown = only(plan).after.map((r) => [r.userId, r.rank, r.points]);
    expect((await getSeasonStandings(seasonId)).map((r) => [r.userId, r.rank, r.points])).toEqual(shown);
    // Descalificada: volvió al grupo y sigue afuera.
    expect(await prisma.seasonMember.findFirstOrThrow({ where: { seasonId, userId: users.gabi } })).toMatchObject({ leftAt: at("2026-12-12"), disqualifiedAt: at("2026-12-12") });
    expect((await run()).saved).toEqual([]); // la segunda vez no hay nada que hacer

    const lines: string[] = [];
    await revertMembers(saved, (l) => lines.push(l), { now: NOW });
    expect(await state()).toEqual(before);
    expect(lines).toEqual([AUTO_ENROLL_WARNING]);
  });

  it("con la membresía automática prendida, el próximo recálculo vuelve a sumar a quien se sacó", async () => {
    const { plan, saved } = await run();
    await revertMembers(saved, () => {}, { now: NOW });
    await recomputeSeason(seasonId, { now: NOW });
    expect((await getSeasonStandings(seasonId)).map((r) => [r.userId, r.rank, r.points])).toEqual(only(plan).after.map((r) => [r.userId, r.rank, r.points]));
    expect(await getInactiveStandings(seasonId)).toEqual([]); // la foto no vuelve sola
  });

  it("deshacer no toca a quien volvió al grupo después de la foto", async () => {
    const { saved } = await run();
    await prisma.groupMember.updateMany({ where: { groupId, userId: users.eva }, data: { leftAt: null } });
    await recomputeSeason(seasonId, { now: NOW });
    const mine = async () => (await getSeasonStandings(seasonId)).find((r) => r.userId === users.eva)?.points;
    const points = await mine();
    expect(points).toBeGreaterThan(89); // también cuenta lo que entrenó afuera
    await revertMembers(saved, () => {}, { now: NOW });
    expect(await mine()).toBe(points);
  });

  it("la foto sobrevive a los recálculos, y descalificar y revertir le devuelve sus puntos", async () => {
    const { plan } = await run();
    const { points } = only(plan).snapshots[0].totals;
    expect(points).toBe(89); // 3 días × 23 + 20 de la semana cumplida
    await recomputeSeason(seasonId, { now: NOW });
    expect((await getInactiveStandings(seasonId)).filter((r) => r.userId !== users.gabi)).toMatchObject([{ userId: users.eva, state: "left", points }]);

    await finalizeSeason(seasonId, { publish: true, now: NOW });
    await disqualifyInClosedSeason({ seasonId, userId: users.eva, byId: users.ana, now: NOW });
    expect((await getInactiveStandings(seasonId)).filter((r) => r.userId !== users.gabi)).toMatchObject([{ userId: users.eva, state: "disqualified", points: 0 }]);
    await undoDisqualification({ seasonId, userId: users.eva, now: NOW });
    expect((await getInactiveStandings(seasonId)).filter((r) => r.userId !== users.gabi)).toMatchObject([{ userId: users.eva, state: "left", points }]);
  });

  it("la simulación lista los premios, quién los ganaría hoy y después, y cuántos entran sin entrenar", async () => {
    await prisma.seasonAward.createMany({
      data: [
        { seasonId, awardType: "ghost", bonusPoints: 0 },
        { seasonId, awardType: "most_days", bonusPoints: 10 },
        { seasonId, awardType: "influencer", bonusPoints: 5 },
      ],
    });
    const plan = await planMembers({ now: NOW });
    expect(only(plan).zeroDays).toBe(1); // Dani
    const lines: string[] = [];
    printMembers(plan, (l) => lines.push(l));
    expect(lines).toContain("  Entran o vuelven con 0 días entrenados: 1 de 3");
    expect(lines).toContain("    El Fantasma (de la vergüenza, sin puntos) · hoy: nadie · después: Dani · CAMBIA");
    expect(lines).toContain(`    ${SEASON_AWARD_INFO.most_days.name} (+10 puntos) · hoy: Ana · después: Beto · CAMBIA`);
    expect(lines).toContain("    El Influencer (+5 puntos) · no se calcula en la simulación");
  });

  describe("foto de la membresía", () => {
    it("sacarla no escribe nada, y no incluye temporadas cerradas", async () => {
      await season("Invierno", "2026-06-01", "2026-08-30", { finalizedAt: at("2026-08-31") });
      const before = await state();
      const snap = await takeMembersSnapshot();
      expect(await state()).toEqual(before);
      expect(snap.seasons.map((s) => s.season)).toEqual(["Verano"]);
      expect(snap.seasons[0].members).toHaveLength(6);
      expect(snap.seasons[0].table).toEqual([{ userId: users.ana, name: "Ana", rank: 1, points: 46 }]);
      expect(snap.seasons[0].members.find((m) => m.userId === users.caro)).toMatchObject({ seasonId, leftAt: at("2026-12-10").toISOString() });
      expect([...snap.seasons[0].inGroup].sort()).toEqual([users.ana, users.beto, users.caro, users.dani, users.gabi].sort());
    });

    it("deshace las altas automáticas, que el archivo de --apply no conoce", async () => {
      const before = await state();
      const snap = await takeMembersSnapshot();
      await recomputeSeason(seasonId, { now: NOW }); // el primer entrenamiento con el código nuevo
      expect(await getSeasonStandings(seasonId)).toHaveLength(4);
      const { saved } = await run();
      expect(only({ seasons: saved })).toMatchObject({ enter: [], back: [] }); // solo la foto de Eva
      await revertMembers(saved, () => {}, { now: NOW });
      expect(await getSeasonStandings(seasonId)).toHaveLength(4); // Beto, Caro y Dani siguen adentro

      const lines: string[] = [];
      await restoreMembers(snap, (l) => lines.push(l), { now: NOW });
      expect(await state()).toEqual(before);
      expect(lines).toEqual(["  Verano: salen 1, vuelven a su fecha de salida 2", AUTO_ENROLL_WARNING]);
      await restoreMembers(snap, () => {}, { now: NOW });
      expect(await state()).toEqual(before); // dos veces da lo mismo
      expect(await takeMembersSnapshot()).toEqual(snap);
    });

    it("alcanza sola después de --apply, sin el archivo de --apply", async () => {
      const before = await state();
      const snap = await takeMembersSnapshot();
      await run();
      await restoreMembers(snap, () => {}, { now: NOW });
      expect(await state()).toEqual(before);
    });

    it("no toca a quien volvió o entró al grupo después, ni a quien se fue o fue descalificado", async () => {
      const snap = await takeMembersSnapshot();
      await prisma.groupMember.updateMany({ where: { groupId, userId: users.eva }, data: { leftAt: null } });
      const hugo = (await prisma.user.create({ data: { id: "u-hugo", email: "hugo@x.com", passwordHash: "x", name: "Hugo" } })).id;
      await prisma.groupMember.create({ data: { groupId, userId: hugo, role: "member", joinedAt: at("2026-12-22") } });
      await recomputeSeason(seasonId, { now: NOW });
      const out = async (userId: string, disqualifiedById?: string) => {
        await prisma.groupMember.updateMany({ where: { groupId, userId }, data: { leftAt: NOW } });
        await prisma.$transaction((tx) => removeFromSeasons(tx, [seasonId], userId, { now: NOW, disqualifiedById }));
      };
      await out(users.beto, users.ana);
      await out(users.ana);

      const lines: string[] = [];
      await restoreMembers(snap, (l) => lines.push(l), { now: NOW });
      expect(lines).toContain("    Siguen compitiendo, porque entraron o volvieron al grupo después de la foto: Eva, Hugo");
      const members = new Map((await state()).members.map((m) => [m.userId, m]));
      expect(members.get(users.eva)).toMatchObject({ leftAt: null });
      expect(members.get(hugo)).toMatchObject({ leftAt: null });
      expect(members.get(users.ana)).toMatchObject({ leftAt: NOW }); // no vuelve a competir quien ya no está en el grupo
      expect(members.get(users.beto)).toMatchObject({ leftAt: NOW, disqualifiedAt: NOW });
      expect(members.get(users.caro)).toMatchObject({ leftAt: at("2026-12-10") });
      expect((await state()).standings.map((r) => r.userId)).toEqual([users.eva, hugo]); // y ninguna fila apagada: el código viejo la mostraría compitiendo
    });

    it("terminada por fecha y sin cerrar: no se toca, igual que con --revert", async () => {
      const snap = await takeMembersSnapshot();
      await recomputeSeason(seasonId, { now: NOW });
      const after = await state();
      const lines: string[] = [];
      await restoreMembers(snap, (l) => lines.push(l), { now: at("2027-02-02") });
      expect(lines).toEqual(["  Verano: ya terminó, se cerró o se borró, no se toca"]);
      expect(await state()).toEqual(after);
    });

    it("volver a la foto y publicar de nuevo: el descalificado recupera su fila, y sus puntos si se los devuelven", async () => {
      await recomputeSeason(seasonId, { now: NOW });
      const snap = await takeMembersSnapshot();
      await prisma.groupMember.updateMany({ where: { groupId, userId: users.caro }, data: { leftAt: NOW } });
      await prisma.$transaction((tx) => removeFromSeasons(tx, [seasonId], users.caro, { now: NOW, disqualifiedById: users.ana }));
      const active = (await table()).active;
      await restoreMembers(snap, () => {}, { now: NOW });
      expect((await table()).out).toEqual([]);

      const plan = await planMembers({ now: NOW });
      const lines: string[] = [];
      printMembers(plan, (l) => lines.push(l));
      expect(lines).toContain('  Reaparece como "Descalificado": Caro, sin puntos');
      const { saved } = await run();
      expect(await table()).toMatchObject({ active });
      expect((await table()).out).toContainEqual([users.caro, "disqualified", 0]);
      expect((await run()).saved).toEqual([]);

      await revertMembers(saved, () => {}, { now: NOW });
      expect((await table()).out).toEqual([]); // deshacer también la saca
      await undoDisqualification({ seasonId, userId: users.caro, now: NOW }); // y sin fila, devolverle la rehace
      expect((await table()).out).toContainEqual([users.caro, "left", expect.any(Number)]);
      const direct = (await table()).out.find((r) => r[0] === users.caro);

      await prisma.seasonMember.updateMany({ where: { seasonId, userId: users.caro }, data: { disqualifiedAt: NOW } });
      await prisma.seasonStanding.deleteMany({ where: { seasonId, userId: users.caro } });
      await prisma.scoreEntry.deleteMany({ where: { seasonId, userId: users.caro } });
      await run();
      await undoDisqualification({ seasonId, userId: users.caro, now: NOW });
      expect((await table()).out.find((r) => r[0] === users.caro)).toEqual(direct);
      expect(direct![2]).toBeGreaterThan(0);
      expect((await table()).active).toEqual(active);
    });

    it("una temporada cerrada o creada después de la foto queda como está, y lo dice", async () => {
      const snap = await takeMembersSnapshot();
      await recomputeSeason(seasonId, { now: NOW });
      await season("Otoño", "2027-03-01", "2027-05-30");
      await prisma.season.update({ where: { id: seasonId }, data: { finalizedAt: NOW } });
      const after = await state();
      const lines: string[] = [];
      await restoreMembers(snap, (l) => lines.push(l), { now: NOW });
      expect(lines).toEqual(["  Verano: ya terminó, se cerró o se borró, no se toca", "  Otoño: se creó después de la foto, no se toca"]);
      expect(await state()).toEqual(after);
    });
  });

  describe("una corrida cortada", () => {
    it("si se corta en el recálculo no queda nada a medias, y volver a correr lo hace entero", async () => {
      const before = await state();
      const plan = await planMembers({ now: NOW });
      // La foto de Eva ya no entra en la tabla: su usuario "no existe". Falla lo último que escribe.
      const broken = { ...plan, seasons: plan.seasons.map((s) => ({ ...s, snapshots: s.snapshots.map((p) => ({ ...p, rank: Number.NaN })) })) };
      await expect(applyMembers(broken, () => {})).rejects.toThrow();
      expect(await state()).toEqual(before);
      await run();
      expect((await table()).active).toEqual(only(plan).after.map((r) => [r.userId, r.rank, r.points]));
    });

    it("miembros escritos y tabla vieja: la simulación lo dice y --apply la rehace", async () => {
      // Así la dejaba el script anterior si se cortaba entre las dos transacciones.
      await prisma.seasonMember.create({ data: { seasonId, userId: users.beto } });
      await prisma.seasonMember.updateMany({ where: { seasonId, userId: { in: [users.caro, users.dani] } }, data: { leftAt: null } });
      const plan = await planMembers({ now: NOW });
      const s = only(plan);
      expect(s).toMatchObject({ enter: [], back: [], leaderChanges: true });
      expect(s.stale?.missing.map((p) => p.name)).toEqual(["Beto", "Caro", "Dani"]);
      const lines: string[] = [];
      printMembers(plan, (l) => lines.push(l));
      expect(lines).toContain("  ATENCIÓN: cambia el primer puesto");
      expect(lines).toContain("  La tabla guardada no coincide con quienes compiten: se recalcula");
      expect(lines).toContain("    Compiten y no están en la tabla: Beto, Caro, Dani");

      await applyMembers(plan, () => {});
      expect((await table()).active).toEqual(s.after.map((r) => [r.userId, r.rank, r.points]));
      expect((await run()).saved).toEqual([]);
    });
  });

  it("quien se fue y quedó en la tabla como si compitiera pasa a ser foto, y los demás no se mueven", async () => {
    await run();
    // Como si el recálculo posterior a salir del grupo hubiera fallado: la fila de Ana quedó activa.
    const left = at("2026-12-22");
    await prisma.groupMember.updateMany({ where: { groupId, userId: users.ana }, data: { leftAt: left } });
    await prisma.seasonMember.updateMany({ where: { seasonId, userId: users.ana }, data: { leftAt: left } });
    const before = await table();
    expect(before.active.map((r) => r[0])).toEqual([users.beto, users.ana, users.caro, users.dani]);

    const plan = await planMembers({ now: NOW });
    expect(only(plan)).toMatchObject({ enter: [], back: [], stale: { missing: [], extra: [{ name: "Ana" }] }, snapshots: [{ name: "Ana" }] });
    await applyMembers(plan, () => {});
    const points = new Map(before.active.map((r) => [r[0], r[2]]));
    expect(await table()).toEqual({
      active: [[users.beto, 1, points.get(users.beto)], [users.caro, 2, points.get(users.caro)], [users.dani, 3, points.get(users.dani)]],
      out: expect.arrayContaining([[users.eva, "left", 89], [users.ana, "left", 46]]),
    });
    expect((await run()).saved).toEqual([]);
  });

  describe("deshacer no pisa lo que pasó después", () => {
    const undo = async (saved: SeasonPlan[], now = NOW) => {
      const lines: string[] = [];
      await revertMembers(saved, (l) => lines.push(l), { now });
      return lines;
    };
    const member = (userId: string) => prisma.seasonMember.findFirst({ where: { seasonId, userId }, select: { leftAt: true, disqualifiedAt: true } });

    it("salió y volvió a entrar por su cuenta: sigue compitiendo, y lo dice", async () => {
      const { saved } = await run();
      for (const id of [users.beto, users.caro]) {
        await leaveGroup(id, groupId, { now: at("2026-12-23", "13:00") });
        await addMember(groupId, id, { allowRemoved: true, now: at("2026-12-23", "14:00") });
      }
      const before = await table();
      expect(await undo(saved)).toEqual(["  Verano: cambiaron después y no se tocan: Beto, Caro", AUTO_ENROLL_WARNING]);
      expect(await member(users.beto)).toEqual({ leftAt: null, disqualifiedAt: null });
      expect(await member(users.caro)).toEqual({ leftAt: null, disqualifiedAt: null });
      expect(await member(users.dani)).toEqual({ leftAt: at("2026-12-12"), disqualifiedAt: null }); // la que no cambió, vuelve
      const points = new Map(before.active.map((r) => [r[0], r[2]]));
      expect((await table()).active).toEqual([[users.beto, 1, points.get(users.beto)], [users.ana, 2, points.get(users.ana)], [users.caro, 3, points.get(users.caro)]]);
    });

    it("se fue o lo descalificaron después: conserva su salida y su marca", async () => {
      const { saved } = await run();
      await leaveGroup(users.caro, groupId, { now: NOW });
      await prisma.$transaction((tx) => removeFromSeasons(tx, [seasonId], users.beto, { now: NOW, disqualifiedById: users.ana }));
      const before = await table();
      expect(await undo(saved)).toContain("  Verano: cambiaron después y no se tocan: Beto, Caro");
      expect(await member(users.beto)).toEqual({ leftAt: NOW, disqualifiedAt: NOW });
      expect(await member(users.caro)).toEqual({ leftAt: NOW, disqualifiedAt: null });
      const after = await table();
      expect(after.out).toEqual(before.out.filter((r) => r[0] !== users.eva && r[0] !== users.gabi)); // las que agregó --apply sí se van
      expect(after.active).toEqual([[users.ana, 1, 46]]);
    });

    it("descalificar a la persona de una foto: la marca queda", async () => {
      const { saved } = await run();
      await prisma.seasonMember.updateMany({ where: { seasonId, userId: users.eva }, data: { disqualifiedAt: NOW } });
      await prisma.$transaction((tx) => settleStandings(tx, seasonId));
      expect(await undo(saved)).toContain("  Verano: cambiaron después y no se tocan: Eva");
      expect((await table()).out).toEqual([[users.eva, "disqualified", 0]]);
    });

    it("la temporada terminó por fecha y nadie la cerró: no se toca", async () => {
      const { saved } = await run();
      const before = await state();
      expect(await undo(saved, at("2027-02-02"))).toEqual(["  Verano: ya terminó, se cerró o se borró, no se toca"]);
      expect(await state()).toEqual(before);
    });
  });

  it("la huella es la misma si nada cambió, y otra si cambia lo que se escribiría", async () => {
    const print = async () => fingerprintMembers(await planMembers({ now: NOW }));
    const first = await print();
    expect(first).toMatch(/^[0-9a-f]{12}$/);
    expect(await print()).toBe(first);
    await train(users.caro, "2026-12-14", 1); // la tabla que se aprobó ya no es la que quedaría
    const second = await print();
    expect(second).not.toBe(first);
    await prisma.groupMember.updateMany({ where: { groupId, userId: users.dani }, data: { leftAt: NOW } });
    expect(await print()).not.toBe(second);
  });

  it("entre la simulación y la escritura alguien salió del grupo: no se lo suma", async () => {
    const plan = await planMembers({ now: NOW });
    await prisma.groupMember.updateMany({ where: { groupId, userId: users.beto }, data: { leftAt: NOW } });
    await applyMembers(plan, () => {});
    expect(await prisma.seasonMember.count({ where: { seasonId, userId: users.beto } })).toBe(0);
    expect((await table()).active.map((r) => r[0])).toEqual([users.ana, users.caro, users.dani]);
  });

  it("la fecha de salida se muestra en la hora del grupo", async () => {
    await prisma.seasonMember.updateMany({ where: { seasonId, userId: users.eva }, data: { leftAt: at("2026-12-16", "22:30") } }); // 17/12 en UTC
    const lines: string[] = [];
    printMembers(await planMembers({ now: NOW }), (l) => lines.push(l));
    expect(lines.find((l) => l.includes("Eva"))).toContain("(se fue el 2026-12-16)");
  });

  it("la foto de quien se fue cuenta lo hecho hasta ese día y no se pisa", async () => {
    const { plan } = await run();
    const [eva] = only(plan).snapshots;
    expect(eva.totals).toMatchObject({ daysTrained: 3, activities: 3, minutes: 135 });
    expect((await getInactiveStandings(seasonId)).filter((r) => r.userId !== users.gabi)).toMatchObject([{ userId: users.eva, state: "left", rank: 5, points: eva.totals.points, daysTrained: 3 }]);
    expect(await getSeasonStandings(seasonId)).toHaveLength(4);
    await prisma.activity.deleteMany({ where: { userId: users.eva } });
    expect((await run()).saved).toEqual([]);
    expect((await getInactiveStandings(seasonId))[0].points).toBe(eva.totals.points);
  });

  it("si alguien se fue con el código nuevo entre la simulación y la escritura, su foto queda como está", async () => {
    const plan = await planMembers({ now: NOW });
    const eva = await prisma.seasonMember.findFirstOrThrow({ where: { seasonId, userId: users.eva } });
    await prisma.seasonStanding.create({
      data: { seasonId, userId: eva.userId, state: "left", rank: 9, points: 77, daysTrained: 3, activities: 3, minutes: 135, weeksGoalMet: 1, currentStreak: 1, bestStreak: 1 },
    });
    await applyMembers(plan, () => {});
    expect((await table()).out).toContainEqual([users.eva, "left", 77]);
  });

  it("compite en la tabla y ya no está en el grupo: la simulación lo saca, igual que lo que queda", async () => {
    await run();
    await prisma.groupMember.updateMany({ where: { groupId, userId: users.beto }, data: { leftAt: NOW } });
    const plan = await planMembers({ now: NOW });
    expect(only(plan).stale?.extra.map((p) => p.name)).toEqual(["Beto"]);
    await applyMembers(plan, () => {});
    expect((await table()).active).toEqual(only(plan).after.map((r) => [r.userId, r.rank, r.points]));
    expect((await table()).out).toContainEqual([users.beto, "left", expect.any(Number)]);
    expect((await run()).saved).toEqual([]);
  });

  it("no toca las terminadas sin publicar ni las cerradas", async () => {
    const ended = await season("Primavera", "2026-09-07", "2026-11-29");
    const closed = await season("Invierno", "2026-06-01", "2026-08-30", { finalizedAt: at("2026-08-31") });
    const { plan } = await run();
    expect(plan.ended.map((s) => s.season)).toEqual(["Primavera"]);
    expect(plan.seasons.map((s) => s.season)).toEqual(["Verano"]);
    expect(await prisma.seasonMember.count({ where: { seasonId: { in: [ended.id, closed.id] } } })).toBe(2);
  });

  it("al deshacer, una temporada que se cerró después queda como está", async () => {
    const { saved } = await run();
    await prisma.season.update({ where: { id: seasonId }, data: { finalizedAt: NOW } });
    const closed = await state();
    const lines: string[] = [];
    await revertMembers(saved, (l) => lines.push(l), { now: NOW });
    expect(lines).toEqual(["  Verano: ya terminó, se cerró o se borró, no se toca"]);
    expect(await state()).toEqual(closed);
  });
});
