import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { addDays, localDateOf, localDateToDbDate, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { getSeasonStandings } from "@/src/server/scoring/queries";
import { recomputeSeason } from "@/src/server/scoring/recompute";
import { standingsView } from "@/src/server/seasons/visibility";
import { getUserStats } from "@/src/server/stats";
import { duelView } from "@/src/components/game/duel-view";
import { getGroupPageData } from "@/src/features/group/page-data";
import { panelState } from "@/src/features/group/panel-state";
import { getFriendsTrainedToday, getHomeRoutines, getHomeSeasons } from "./queries";
import { weekView } from "./week";

const TZ = "America/Argentina/Buenos_Aires";
const NOW = new Date("2026-11-04T15:00:00Z"); // miércoles 4/11, 12:00 en Buenos Aires
const today = localDateOf(NOW, TZ);
const opts = { now: NOW };

async function setup() {
  const mk = (name: string) => prisma.user.create({ data: { email: `${name}@t.com`, passwordHash: "x", name: `${name} Pérez`, timezone: TZ } });
  const [ana, beto, caro] = [await mk("Ana"), await mk("Beto"), await mk("Caro")];
  const cat = await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } });
  const group = await prisma.group.create({
    data: { name: "Los Bravos", timezone: TZ, members: { create: [ana, beto, caro].map((u) => ({ userId: u.id, role: "member" as const })) } },
  });
  const season = (name: string, start: string, end: string, extra: { finalizedAt?: Date; resultsPublishedAt?: Date; resultsReveal?: "auto" | "manual" } = {}) =>
    prisma.season.create({
      data: {
        groupId: group.id,
        name,
        startDate: localDateToDbDate(start),
        endDate: localDateToDbDate(end),
        ...extra,
        categories: { create: [{ activityCategoryId: cat.id, weight: 1 }] },
        members: { create: [ana, beto, caro].map((u) => ({ userId: u.id })) },
      },
    });
  const act = (userId: string, date: string, time: string, routineId?: string, durationMinutes = 45) =>
    prisma.activity.create({ data: { userId, activityCategoryId: cat.id, startedAt: zonedToUtc(date, time, TZ), durationMinutes, routineId } });
  return { ana, beto, caro, cat, group, season, act };
}

describe("datos de Inicio", () => {
  beforeEach(resetDb);
  afterEach(() => vi.unstubAllEnvs());

  it("tres entrenamientos el mismo día: un día en Inicio y uno en la temporada", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    const { ana, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-29");
    for (const time of ["07:00", "13:00", "19:00"]) await act(ana.id, "2026-11-02", time);
    await recomputeSeason(s.id, { now: NOW });

    const stats = await getUserStats(ana.id, { now: NOW });
    const week = weekView({ days: stats.thisWeek.days, done: stats.thisWeek.done, today, goal: stats.thisWeek.goal, streak: 0, activeWeeks: 1, totalWorkouts: 3, pointsToday: 0 });
    const view = await standingsView({ seasonId: s.id, viewerId: ana.id, now: NOW });
    expect(week.done).toBe(1);
    expect(view.me?.weekDays).toBe(1);
  });

  it("vos y el de arriba: solo su distancia; nadie: quiénes entrenaron y tus días", async () => {
    const { ana, beto, caro, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-29");
    await act(ana.id, "2026-11-02", "08:00");
    for (const d of ["02", "03"]) await act(beto.id, `2026-11-${d}`, "08:00");
    for (const d of ["02", "03", "04"]) await act(caro.id, `2026-11-${d}`, "08:00");
    const as = async (pointsVisibility: "chase" | "hidden") => {
      await prisma.season.update({ where: { id: s.id }, data: { pointsVisibility } });
      await recomputeSeason(s.id, { now: NOW });
      return (await getHomeSeasons(ana.id, opts)).live[0];
    };
    const chase = await as("chase");
    expect(chase).toMatchObject({ standing: { rank: 3, points: 23 }, rivals: [{ who: { id: beto.id }, points: 46 }], phrase: "Estás a 23 de Beto.", hideNumbers: true, trained: [] });
    const hidden = await as("hidden");
    expect(hidden).toMatchObject({ standing: { rank: null, points: 23 }, rivals: [], phrase: "Llevás 1 de 3 días esta semana.", weeklyGoal: 3, hideNumbers: false });
    expect(hidden.trained.map((t) => [t.who.id, t.weekDays])).toEqual([[beto.id, 2], [caro.id, 3]]);
  });

  it("temporada en juego: mis números son los de la tabla, con rivales", async () => {
    const { ana, beto, caro, group, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await act(ana.id, "2026-11-02", "08:00");
    await act(beto.id, "2026-11-02", "08:00");
    await act(beto.id, "2026-11-03", "08:00");
    await recomputeSeason(s.id, { now: NOW });

    const { firstGroup, live, unpublished, published } = await getHomeSeasons(ana.id, opts);
    // Lo que muestra el grupo, dicho por el código del grupo.
    const { board } = await getGroupPageData(group.id, { id: ana.id, timezone: TZ }, { now: NOW });
    expect(live[0].standing).toEqual({ rank: board!.me!.rank, points: board!.me!.points });
    expect(live[0].rivals.map((r) => r.points)).toEqual([beto, caro].map((u) => board!.rows.find((r) => r.userId === u.id)!.points));
    const rows = await getSeasonStandings(s.id);
    const mine = rows.find((r) => r.userId === ana.id)!;
    const theirs = rows.find((r) => r.userId === beto.id)!;
    expect(firstGroup).toEqual({ id: group.id, name: "Los Bravos", isAdmin: false });
    expect([unpublished, published]).toEqual([[], []]);
    expect(live).toHaveLength(1);
    expect(live[0]).toMatchObject({ groupId: group.id, groupName: "Los Bravos", seasonName: "Verano", timeLeft: "Quedan 14 días", standing: { rank: mine.rank, points: mine.points } });
    // Beto adelante; Caro, sin nada, atrás.
    expect(live[0].rivals.map((r) => [r.who.name, r.points])).toEqual([["Beto Pérez", theirs.points], ["Caro Pérez", 0]]);
    const gap = theirs.points - mine.points;
    expect(live[0].phrase).toBe(`Estás a ${gap} de Beto.`);
    expect(live[0].shortPhrase).toBe(`A ${gap} de Beto`);
  });

  it("yendo primero", async () => {
    const { ana, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await act(ana.id, "2026-11-02", "08:00");
    await recomputeSeason(s.id, { now: NOW });
    const [first] = (await getHomeSeasons(ana.id, opts)).live;
    expect(first.standing?.rank).toBe(1);
    expect(first.phrase).toBe("Vas primero.");
  });

  it("sin haber entrenado hoy, ni el duelo ni la frase prometen qué pasa si entrenás", async () => {
    const { ana, beto, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await act(ana.id, "2026-11-02", "08:00", undefined, 45);
    await act(beto.id, "2026-11-02", "08:00", undefined, 120);
    await recomputeSeason(s.id, { now: NOW });
    for (const u of [ana, beto]) {
      const [live] = (await getHomeSeasons(u.id, opts)).live;
      const view = duelView({ ...live, me: live.standing!.points });
      expect(view?.kind).toBe("duel");
      expect(JSON.stringify([view, live.phrase, live.shortPhrase])).not.toContain("Entrenando hoy");
    }
  });

  it("descalificado: ni puesto ni puntos, y el motivo; al resto no le cambia nada", async () => {
    const { ana, beto, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await act(ana.id, "2026-11-02", "08:00");
    await act(beto.id, "2026-11-02", "08:00");
    await prisma.seasonMember.updateMany({ where: { seasonId: s.id, userId: ana.id }, data: { disqualifiedAt: NOW } });
    await recomputeSeason(s.id, { now: NOW });
    expect((await getHomeSeasons(ana.id, opts)).live).toMatchObject([{ outside: "disqualified", standing: null, rivals: [], phrase: null, shortPhrase: null }]);
    expect((await getHomeSeasons(beto.id, opts)).live).toMatchObject([{ outside: null, standing: { rank: 1, points: 23 } }]);
  });

  it("se fue de la temporada y sigue en el grupo: dice que se fue, sin puesto ni puntos", async () => {
    const { ana, season, act } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await act(ana.id, "2026-11-02", "08:00");
    await recomputeSeason(s.id, { now: NOW });
    await prisma.seasonMember.updateMany({ where: { seasonId: s.id, userId: ana.id }, data: { leftAt: NOW } });
    await prisma.seasonStanding.updateMany({ where: { seasonId: s.id, userId: ana.id }, data: { state: "left" } });
    expect((await getHomeSeasons(ana.id, opts)).live).toMatchObject([{ outside: "left", standing: null, rivals: [], phrase: null }]);
  });

  it("en el grupo y sin fila todavía: no compite; el recálculo lo suma", async () => {
    const { ana, season } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await recomputeSeason(s.id, { now: NOW });
    await prisma.seasonMember.deleteMany({ where: { seasonId: s.id, userId: ana.id } });
    await prisma.seasonStanding.deleteMany({ where: { seasonId: s.id, userId: ana.id } });
    expect((await getHomeSeasons(ana.id, opts)).live).toMatchObject([{ outside: "pending", standing: null, rivals: [], phrase: null, shortPhrase: null }]);
    await recomputeSeason(s.id, { now: NOW });
    expect((await getHomeSeasons(ana.id, opts)).live).toMatchObject([{ outside: null, standing: { points: 0 } }]);
  });

  describe("qué temporada muestra: la misma que la página del grupo", () => {
    /** La principal según la página del grupo. */
    const panel = async (groupId: string, userId: string) => {
      const d = await getGroupPageData(groupId, { id: userId, timezone: TZ }, { now: NOW });
      return panelState(d.current, d.upcoming, d.published);
    };

    it("solo hay una por empezar: la nombra, dice cuándo y si ya estás", async () => {
      const { ana, group, season } = await setup();
      await season("Más lejana", addDays(today, 40), addDays(today, 60));
      const next = await season("Verano", addDays(today, 10), addDays(today, 38));
      await prisma.seasonMember.deleteMany({ where: { seasonId: next.id, userId: ana.id } });

      expect(await panel(group.id, ana.id)).toMatchObject({ kind: "upcoming", season: { id: next.id, joined: false } });
      const home = await getHomeSeasons(ana.id, opts);
      expect([home.live, home.unpublished]).toEqual([[], []]);
      expect(home.upcoming).toEqual([
        { groupId: group.id, groupName: "Los Bravos", seasonId: next.id, seasonName: "Verano", dates: "14 nov al 12 dic", startsIn: "Empieza en 10 días", startDate: "14 nov", joined: false },
      ]);
    });

    it("dos terminadas sin publicar: una sola, la última", async () => {
      const { ana, group, season } = await setup();
      await season("Clausura", addDays(today, -60), addDays(today, -32), { resultsReveal: "manual" });
      const last = await season("Apertura", addDays(today, -30), addDays(today, -2), { resultsReveal: "manual", finalizedAt: NOW });
      expect(await panel(group.id, ana.id)).toMatchObject({ kind: "unpublished", season: { id: last.id } });
      const home = await getHomeSeasons(ana.id, opts);
      expect(home.unpublished.map((s) => s.seasonId)).toEqual([last.id]);
      expect([home.live, home.upcoming, home.published]).toEqual([[], [], []]);
    });

    it("con una en juego, la próxima se ve al abrir el grupo", async () => {
      const { ana, group, season } = await setup();
      const s = await season("Verano", "2026-11-02", "2026-11-18");
      await season("Otoño", addDays(today, 40), addDays(today, 60));
      await recomputeSeason(s.id, { now: NOW });
      expect(await panel(group.id, ana.id)).toMatchObject({ kind: "in-play", season: { id: s.id }, next: { name: "Otoño" } });
      const home = await getHomeSeasons(ana.id, opts);
      expect([home.live.map((x) => x.seasonId), home.upcoming]).toEqual([[s.id], []]);
    });
  });

  it("en juego en varios grupos: en el orden en que entraste", async () => {
    const { ana, group, season } = await setup();
    const first = await season("Verano", "2026-11-02", "2026-11-18");
    await recomputeSeason(first.id, { now: NOW });
    for (const name of ["Dos", "Tres"]) {
      const g = await prisma.group.create({ data: { name, timezone: TZ, members: { create: { userId: ana.id, role: "member", joinedAt: new Date(Date.now() + (name === "Dos" ? 1 : 2) * 60_000) } } } });
      await prisma.season.create({ data: { groupId: g.id, name, startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-18") } });
    }
    expect((await getHomeSeasons(ana.id, opts)).live.map((s) => s.groupName)).toEqual([group.name, "Dos", "Tres"]);
  });

  it("de un grupo que dejaste no queda nada", async () => {
    const { ana, group, season } = await setup();
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await recomputeSeason(s.id, { now: NOW });
    await prisma.groupMember.updateMany({ where: { groupId: group.id, userId: ana.id }, data: { leftAt: NOW } });
    expect(await getHomeSeasons(ana.id, opts)).toEqual({ firstGroup: null, live: [], upcoming: [], unpublished: [], published: [] });
  });

  it("una publicada en la que no estuviste no se anuncia, y quien se fue no cuenta en las personas", async () => {
    const { ana, beto, caro, season } = await setup();
    const s = await season("Primavera", "2026-08-31", "2026-10-11", { finalizedAt: NOW, resultsPublishedAt: NOW });
    await prisma.seasonMember.deleteMany({ where: { seasonId: s.id, userId: ana.id } });
    await prisma.seasonMember.updateMany({ where: { seasonId: s.id, userId: caro.id }, data: { leftAt: NOW } });
    expect((await getHomeSeasons(ana.id, opts)).published).toEqual([]);
    expect((await getHomeSeasons(beto.id, opts)).published.map((p) => p.people)).toEqual([1]);
  });

  it("a las 22:00 en Buenos Aires (ya mañana en UTC), hoy sigue siendo hoy", async () => {
    const { ana, beto, season, act } = await setup();
    const night = new Date("2026-11-05T01:00:00Z"); // miércoles 4/11, 22:00
    await prisma.follow.create({ data: { followerId: ana.id, followingId: beto.id } });
    const routine = await prisma.routine.create({ data: { name: "Piernas", userId: ana.id } });
    const mine = await act(ana.id, "2026-11-04", "09:00", routine.id);
    await act(beto.id, "2026-11-04", "09:30");
    const s = await season("Verano", "2026-11-02", "2026-11-18");
    await recomputeSeason(s.id, { now: night });

    const r = await getHomeRoutines(ana.id, { now: night, tz: TZ });
    expect(r.workoutsToday.map((w) => w.activityId)).toEqual([mine.id]);
    expect(r.all[0].lastUsedOn).toBe("2026-11-04");
    expect((await getFriendsTrainedToday(ana.id, { now: night, tz: TZ })).map((w) => w.id)).toEqual([beto.id]);
    // Quedan 14 días y no 13; y como hoy ya sumó, no hay promesa.
    expect((await getHomeSeasons(ana.id, { now: night })).live).toMatchObject([{ timeLeft: "Quedan 14 días" }]);
  });

  it("sin publicar, publicada hace poco y publicada hace mucho", async () => {
    const { ana, season } = await setup();
    const day = 86_400_000;
    await season("Clausura", addDays(today, -30), addDays(today, -2), { resultsReveal: "manual" });
    await season("Primavera", "2026-08-31", "2026-10-11", { finalizedAt: NOW, resultsPublishedAt: new Date(NOW.getTime() - 3 * day) });
    await season("Vieja", "2026-06-01", "2026-06-28", { finalizedAt: NOW, resultsPublishedAt: new Date(NOW.getTime() - 40 * day) });
    await season("Próxima", addDays(today, 10), addDays(today, 40));

    const { live, unpublished, published } = await getHomeSeasons(ana.id, opts);
    expect(live).toEqual([]);
    expect(unpublished.map((s) => s.seasonName)).toEqual(["Clausura"]);
    expect(published.map((s) => [s.seasonName, s.people, s.weeks])).toEqual([["Primavera", 3, 6]]);
  });

  it("rutinas: la que toca primero, la de hoy al final con sus reacciones", async () => {
    const { ana, beto, act } = await setup();
    const mk = (name: string) => prisma.routine.create({ data: { name, userId: ana.id } });
    const [legs, push, pull] = [await mk("Piernas"), await mk("Empuje"), await mk("Tirón")];
    await prisma.exercise.create({
      data: {
        slug: "sentadilla",
        name: "Sentadilla",
        muscles: { create: [{ percentage: 100, muscle: { create: { name: "Cuádriceps", slug: "quads", groupKey: "legs" } } }] },
        routines: { create: [{ routineId: legs.id, position: 0, sets: { create: [{ position: 0 }] } }] },
      },
    });
    await act(ana.id, addDays(today, -9), "18:00", legs.id, 65);
    await act(ana.id, addDays(today, -6), "18:00", push.id, 58);
    const done = await act(ana.id, today, "08:00", pull.id, 62);
    await prisma.reaction.create({ data: { activityId: done.id, userId: beto.id, emoji: "fire" } });
    // Beto puso dos: en Inicio aparece una sola vez, con la primera.
    await prisma.reaction.create({ data: { activityId: done.id, userId: beto.id, emoji: "muscle", createdAt: new Date(Date.now() + 1000) } });

    const r = await getHomeRoutines(ana.id, { now: NOW, tz: TZ });
    expect(r.all).toHaveLength(3);
    expect(r.top.map((x) => [x.name, x.lastUsedOn, x.usualMinutes, x.muscles.map((m) => m.groupKey)])).toEqual([
      ["Piernas", addDays(today, -9), 65, ["legs"]],
      ["Empuje", addDays(today, -6), 58, []],
      ["Tirón", today, 62, []],
    ]);
    expect(r.workoutsToday).toEqual([{ activityId: done.id, routineId: pull.id, title: "Tirón", durationMinutes: 62, received: [{ emoji: "🔥", name: "Beto" }] }]);
  });

  it("ya entrenaron hoy: seguidos, sin repetir, el más reciente primero", async () => {
    const { ana, beto, caro, act } = await setup();
    await prisma.follow.createMany({ data: [beto, caro].map((u) => ({ followerId: ana.id, followingId: u.id })) });
    await act(caro.id, today, "07:30");
    await act(beto.id, today, "08:10");
    await act(beto.id, today, "10:00");
    await act(ana.id, today, "11:00");
    expect((await getFriendsTrainedToday(ana.id, { now: NOW, tz: TZ })).map((w) => w.id)).toEqual([beto.id, caro.id]);
    expect(await getFriendsTrainedToday(beto.id, { now: NOW, tz: TZ })).toEqual([]);
  });
});
