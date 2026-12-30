import { beforeEach, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { POINTS, blindSeason } from "@/tests/setup/blind-season";

vi.mock("server-only", () => ({}));
import { finalizeSeason } from "@/src/server/scoring/recompute";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { deliveryOf } from "@/src/features/season/delivery/build";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { getResultsDocument, getResultsExport } from "./results";

beforeEach(async () => resetDb());

it("premios con empate y sin ganador, podio, tabla, quienes ya no compiten y cuentas eliminadas", async () => {
  const { users, season } = await blindSeason("hidden", "closed");
  await prisma.seasonAward.deleteMany();
  await prisma.seasonStanding.update({ where: { seasonId_userId: { seasonId: season.id, userId: users.maca.id } }, data: { state: "disqualified" } });
  await prisma.user.update({ where: { id: users.fede.id }, data: { deletedAt: new Date() } });
  await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "legs", bonusPoints: 0 } });
  await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "most_days", bonusPoints: 10, winners: { create: [users.nacho, users.flor].map((u) => ({ userId: u.id, value: 17 })) } } });
  const d = await getResultsDocument(season.id);
  expect(d).toMatchObject({ group: "Los Bravos", season: "Verano" });
  expect(d.awards).toEqual([
    { name: "El más constante", detail: "Más días entrenados", winners: ["Flor", "Nacho"], value: "17 días", points: 10, runnersUp: [{ rank: 3, names: ["Cuenta eliminada"], value: "7 días" }] },
    { name: "El Piernas", detail: "Más series de piernas", winners: [], value: "", points: 0, runnersUp: [] },
  ]);
  expect(d.podium.map((p) => p.name)).toEqual(["Flor", "Nacho", "Cuenta eliminada"]);
  expect(d.table).toHaveLength(3);
  expect(d.out).toEqual([
    { name: "Juli", label: "Se fue", points: POINTS.juli },
    { name: "Maca", label: "Descalificado", points: null },
    { name: "Leo", label: "Descalificado", points: null },
  ]);
});

const TZ = "America/Argentina/Buenos_Aires";
const CLOSED = new Date("2026-11-16T03:15:00Z");
const LATER = new Date("2026-11-20T15:00:00Z");

/** Dos semanas, objetivo de 2 días, cerrada por el motor. Ana 4 días, Beto 3, Caro 2 y Dani ninguno; dos se llaman Ana. */
async function closedSeason() {
  const make = (key: string, name: string) => prisma.user.create({ data: { email: `${key}@secreto.com`, passwordHash: "x", name, timezone: TZ } });
  const [ana, beto, caro, dani] = [await make("ana", "Ana"), await make("beto", "Beto"), await make("caro", "Caro"), await make("dani", "Ana")];
  const people = [ana, beto, caro, dani];
  const run = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const group = await prisma.group.create({
    data: { name: "Los Bravos", timezone: TZ, ownerId: ana.id, createdAt: new Date("2026-10-01T15:00:00Z"), members: { create: people.map((u) => ({ userId: u.id, role: u === ana ? ("admin" as const) : ("member" as const) })) } },
  });
  const season = await prisma.season.create({
    data: {
      groupId: group.id, name: "Verano", startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-15"), weeklyGoal: 2, resultsReveal: "manual",
      categories: { create: [{ activityCategoryId: run.id, weight: 1 }] },
      members: { create: people.map((u) => ({ userId: u.id })) },
      awards: { create: [{ awardType: "popular", bonusPoints: 5 }, { awardType: "most_days", bonusPoints: 10 }, { awardType: "ghost", bonusPoints: 50 }, { awardType: "running", bonusPoints: 0 }] },
    },
  });
  const act = (userId: string, date: string, minutes: number, createdAt = zonedToUtc(date, "19:00", TZ)) =>
    prisma.activity.create({ data: { userId, activityCategoryId: run.id, startedAt: zonedToUtc(date, "18:00", TZ), durationMinutes: minutes, createdAt } });
  const first = await act(ana.id, "2026-11-02", 30);
  for (const d of ["2026-11-04", "2026-11-09", "2026-11-11"]) await act(ana.id, d, 30);
  const long = await act(beto.id, "2026-11-03", 90);
  for (const d of ["2026-11-05", "2026-11-10"]) await act(beto.id, d, 60);
  for (const d of ["2026-11-03", "2026-11-04"]) await act(caro.id, d, 45);
  const react = (activityId: string, userId: string, createdAt: Date) => prisma.reaction.create({ data: { activityId, userId, emoji: "fire", createdAt } });
  const before = new Date("2026-11-12T12:00:00Z");
  await react(first.id, beto.id, before);
  await react(first.id, caro.id, before);
  await react(long.id, ana.id, before);
  await finalizeSeason(season.id, { publish: false, now: CLOSED });
  return { ana, beto, caro, dani, group, season, long, act, react };
}

it("cada premio con su segundo y su tercero, sacados de la misma regla que el ganador", async () => {
  const { season } = await closedSeason();
  const d = await getResultsDocument(season.id);
  expect(d.awards.map((a) => [a.name, a.winners, a.value, a.points, a.runnersUp])).toEqual([
    ["El más constante", ["Ana"], "4 días", 10, [{ rank: 2, names: ["Beto"], value: "3 días" }, { rank: 3, names: ["Caro"], value: "2 días" }]],
    ["Forrest Gump", ["Beto"], "3 h 30 min", 0, [{ rank: 2, names: ["Ana"], value: "2 h" }, { rank: 3, names: ["Caro"], value: "1 h 30 min" }]],
    ["El Popular", ["Ana"], "2 reacciones", 5, [{ rank: 2, names: ["Beto"], value: "1 reacción" }]],
    ["El Fantasma", ["Ana"], "0 días", 0, [{ rank: 2, names: ["Caro"], value: "2 días" }, { rank: 3, names: ["Beto"], value: "3 días" }]],
  ]);
  expect(d.dates).toBe("2 de noviembre al 15 de noviembre de 2026");
});

it("lo que pasa después del cierre no mueve a nadie", async () => {
  const { season, beto, caro, ana, long, act, react } = await closedSeason();
  const before = await getResultsDocument(season.id);
  for (const u of [ana, caro]) await react(long.id, u.id, LATER).catch(() => null); // Ana ya había reaccionado
  await act(caro.id, "2026-11-12", 200, LATER);
  expect(await getResultsDocument(season.id)).toEqual(before);
  await prisma.activity.deleteMany({ where: { userId: beto.id } }); // como al borrar la cuenta
  expect((await getResultsDocument(season.id)).awards[0]).toEqual(before.awards[0]);
});

it("los números son los de la entrega", async () => {
  const { season, group, beto } = await closedSeason();
  const d = await getResultsDocument(season.id);
  await prisma.season.update({ where: { id: season.id }, data: { resultsPublishedAt: LATER } });
  const page = (await getSeasonPageData(group.id, season.id, { id: beto.id, timezone: TZ }, { now: LATER }))!;
  const { facts } = deliveryOf(page);
  expect(facts).toHaveLength(4);
  expect(d.numbers.slice(0, 4)).toEqual(facts);
  expect(d.numbers.slice(4).map((n) => n.label)).toEqual(["Días entrenados", "La más popular", "Día más activo", "Mejor semana"]);
  expect(d.people).toContainEqual({ name: "Beto", days: "3", workouts: "3", hours: "3,5", weeks: "1 de 2", streak: "1" });
});

it("el archivo de datos: todo, con nombres y números, sin ids ni emails", async () => {
  const { season, group, ana, beto, caro, dani } = await closedSeason();
  const e = await getResultsExport(season.id);
  expect(e.grupo).toEqual({ nombre: "Los Bravos", creadoEl: "2026-10-01" });
  expect(e.temporada).toEqual({ nombre: "Verano", empieza: "2026-11-02", termina: "2026-11-15", semanas: 2, objetivoDiasPorSemana: 2 });
  expect(e.tablaFinal.map((r) => r.nombre).sort()).toEqual(["Ana", "Ana (2)", "Beto", "Caro"]);
  const award = (name: string) => e.premios.find((p) => p.nombre === name)!;
  expect(award("El más constante")).toMatchObject({ descripcion: "Más días entrenados", puntosPorGanarlo: 10, ganadores: ["Ana"] });
  expect(award("El más constante").ranking).toEqual([
    { puesto: 1, nombre: "Ana", valor: 4, texto: "4 días" },
    { puesto: 2, nombre: "Beto", valor: 3, texto: "3 días" },
    { puesto: 3, nombre: "Caro", valor: 2, texto: "2 días" },
    { puesto: null, nombre: "Ana (2)", valor: 0, texto: "0 días" },
  ]);
  expect(award("El Fantasma")).toMatchObject({ puntosPorGanarlo: 0, ganadores: ["Ana (2)"] });
  expect(e.datosDivertidos).toMatchObject({ semanas: 2, personas: 4, entrenamientos: 9, minutosEntrenados: 420, horasEntrenadas: 7, diasEntrenados: 9, actividadMasPopular: { nombre: "Running", entrenamientos: 9 }, mejorSemana: { desde: "2026-11-02", hasta: "2026-11-08", diasEntrenados: 6 } });
  expect(e.totalesPorPersona.find((p) => p.nombre === "Beto")).toEqual({ nombre: "Beto", diasEntrenados: 3, entrenamientos: 3, minutosEntrenados: 210, semanasCumplidas: 1, mejorRachaDeSemanas: 1, premiosGanados: ["Forrest Gump"] });
  const text = JSON.stringify(e);
  for (const secret of ["@", season.id, group.id, ana.id, beto.id, caro.id, dani.id]) expect(text).not.toContain(secret);
});
