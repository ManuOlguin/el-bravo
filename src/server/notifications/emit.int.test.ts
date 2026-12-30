import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { resetDb, prisma } from "@/tests/setup/db";
import { localDateToDbDate } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { createActivity, updateActivity } from "@/src/server/activities/service";
import { getUserStats } from "@/src/server/stats";
import { setWeeklyGoal } from "@/src/server/stats/goal";
import { recomputeSeason } from "@/src/server/scoring/recompute";
import { notify } from "./notify";
import { emitDueSeasonStarts, emitRecentlyPublishedSeasons, emitSeasonPublished } from "./emit";

const TZ = "America/Argentina/Buenos_Aires";
// Miércoles 4/11/2026 15:00 en Buenos Aires. La semana arranca el lunes 2/11.
const NOW = new Date("2026-11-04T18:00:00Z");

let catId: string;
async function user(name: string) {
  return prisma.user.create({ data: { email: `${name.toLowerCase()}@t.com`, passwordHash: "x", name, timezone: TZ } });
}
async function groupWith(name: string, userIds: string[]) {
  return prisma.group.create({
    data: {
      name,
      timezone: TZ,
      members: { create: userIds.map((userId, i) => ({ userId, role: i === 0 ? ("admin" as const) : ("member" as const) })) },
    },
  });
}
function train(userId: string, localDate: string, localTime = "18:00", durationMinutes = 45) {
  return createActivity(userId, { clientRequestId: randomUUID(), activityCategoryId: catId, localDate, localTime, durationMinutes, exercises: [] });
}
const optIn = (userId: string, type: "first_workout_of_week" | "streak_milestone") =>
  prisma.notificationPreference.create({ data: { userId, type, inApp: true, push: true } });
const notifs = (where: Record<string, unknown> = {}) =>
  prisma.notification.findMany({ where, orderBy: { createdAt: "asc" }, select: { recipientId: true, type: true, actorId: true, groupId: true, dedupeKey: true } });

describe("emitActivityNotifications (integración)", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    await resetDb();
    catId = (await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } })).id;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("el primero en entrenar el lunes notifica al otro miembro; un segundo entrenamiento no vuelve a notificar", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    await optIn(lucio.id, "first_workout_of_week");

    await train(manu.id, "2026-11-02");
    let rows = await notifs({ type: "first_workout_of_week" });
    expect(rows).toEqual([
      { recipientId: lucio.id, type: "first_workout_of_week", actorId: manu.id, groupId: g.id, dedupeKey: `first_week:${g.id}:2026-11-02:${lucio.id}` },
    ]);

    await train(manu.id, "2026-11-03"); // segundo día del actor
    await train(lucio.id, "2026-11-03"); // Lucio no es el primero
    rows = await notifs({ type: "first_workout_of_week" });
    expect(rows).toHaveLength(1);
  });

  it("por modo: hidden no dice que te pasaron; chase sí, sin el puesto; rival_close solo en all", async () => {
    for (const mode of ["all", "chase", "hidden"] as const) {
      await resetDb();
      catId = (await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } })).id;
      const manu = await user("Manu");
      const lucio = await user("Lucio");
      const ana = await user("Ana");
      const g = await groupWith("Los Bravos", [manu.id, lucio.id, ana.id]);
      await prisma.season.create({
        data: {
          groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-29"), weeklyGoal: 7, pointsVisibility: mode,
          members: { create: [manu, lucio, ana].map((u) => ({ userId: u.id })) },
          categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
        },
      });
      await train(lucio.id, "2026-11-02", "18:00", 30); // queda abajo de Manu
      await train(ana.id, "2026-11-02", "18:00", 45);
      await train(ana.id, "2026-11-03", "18:00", 45); // queda arriba, a menos de 20
      await prisma.notification.deleteMany();
      await train(manu.id, "2026-11-04", "18:00", 60);
      const over = await prisma.notification.findMany({ where: { type: "rank_overtaken" } });
      const close = await prisma.notification.findMany({ where: { type: "rival_close" } });
      expect(over.map((n) => n.recipientId), mode).toEqual(mode === "hidden" ? [] : [lucio.id]);
      expect(close.map((n) => n.recipientId), mode).toEqual(mode === "all" ? [ana.id] : []);
      if (mode === "chase") expect(over[0].data).not.toHaveProperty("rankAfter");
      if (mode === "all") expect((close[0].data as { points: number }).points).toBeLessThanOrEqual(20);
    }
  });

  /** Manu arranca último y pasa a todos los de `points` (30 min = 20 puntos por día). Devuelve a quiénes les avisa. */
  async function overtake(mode: "all" | "chase", days: Record<string, number>) {
    await resetDb();
    catId = (await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } })).id;
    const manu = await user("Manu");
    const others = await Promise.all(Object.keys(days).map((name) => user(name)));
    const g = await groupWith("Los Bravos", [manu.id, ...others.map((o) => o.id)]);
    const s = await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-10-19"), endDate: localDateToDbDate("2026-11-29"), weeklyGoal: 7, activeStreakBonusStep: 0, pointsVisibility: mode,
        members: { create: [manu, ...others].map((u) => ({ userId: u.id })) },
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    });
    for (const o of others) {
      for (let i = 0; i < days[o.name!]; i++) await prisma.activity.create({ data: { userId: o.id, activityCategoryId: catId, startedAt: new Date(`2026-10-${20 + i}T21:00:00Z`), durationMinutes: 30 } });
    }
    for (const day of ["20", "21", "22"]) await prisma.activity.create({ data: { userId: manu.id, activityCategoryId: catId, startedAt: new Date(`2026-10-${day}T10:00:00Z`), durationMinutes: 20 } });
    await recomputeSeason(s.id, { now: NOW });
    await train(manu.id, "2026-11-04", "09:00", 240);
    const rows = await prisma.notification.findMany({ where: { type: "rank_overtaken" }, select: { recipientId: true } });
    return rows.map((r) => others.find((o) => o.id === r.recipientId)!.name).sort();
  }

  it("te pasaron, en chase: solo a quien queda justo debajo, que es quien lo ve arriba en su tabla", async () => {
    const passed = { Ana: 5, Beto: 4, Caro: 3 }; // 100, 80 y 60; Manu pasa de 51 a más de 90
    expect(await overtake("all", { ...passed, Ana: 4 })).toEqual(["Ana", "Beto", "Caro"]);
    expect(await overtake("chase", passed)).toEqual(["Beto"]); // a Ana no la pasó; Caro no puede saberlo
    // Empatados justo debajo: cada uno ve arriba al otro, no a Manu.
    expect(await overtake("chase", { Ana: 4, Beto: 4, Caro: 3 })).toEqual([]);
  });

  describe("la semana de la temporada, con la regla de los puntos", () => {
    async function season(startDate: string, weeklyGoal: number) {
      const [manu, lucio] = [await user("Manu"), await user("Lucio")];
      const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
      const s = await prisma.season.create({
        data: {
          groupId: g.id, name: "Verano", startDate: localDateToDbDate(startDate), endDate: localDateToDbDate("2026-11-29"), weeklyGoal,
          categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
        },
      });
      const met = async () => ({
        sent: (await prisma.notification.findMany({ where: { type: "weekly_goal_met" }, select: { data: true } })).map((n) => (n.data as { goal: number }).goal),
        lines: await prisma.scoreEntry.count({ where: { seasonId: s.id, kind: "weekly_goal" } }),
      });
      return { manu, met };
    }

    it("empieza un martes con objetivo 7: seis días la cumplen, y avisa ese día", async () => {
      vi.setSystemTime(new Date("2026-11-08T23:30:00Z"));
      const { manu, met } = await season("2026-11-03", 7);
      for (const d of [3, 4, 5, 6, 7]) await train(manu.id, `2026-11-0${d}`);
      expect(await met()).toEqual({ sent: [], lines: 0 });
      await train(manu.id, "2026-11-08");
      expect(await met()).toEqual({ sent: [6], lines: 1 });
    });

    it("empieza un sábado con objetivo 3: dos días la cumplen, con un solo bono y una sola notificación", async () => {
      vi.setSystemTime(new Date("2026-11-08T23:30:00Z"));
      const { manu, met } = await season("2026-11-07", 3);
      await train(manu.id, "2026-11-06"); // antes de empezar: no cuenta
      await train(manu.id, "2026-11-07");
      expect(await met()).toEqual({ sent: [], lines: 0 });
      await train(manu.id, "2026-11-08");
      expect(await met()).toEqual({ sent: [2], lines: 1 });
    });

    it("un día que no llega al mínimo no cuenta; el que lo completa, sí", async () => {
      const { manu, met } = await season("2026-11-02", 2);
      await train(manu.id, "2026-11-02");
      await train(manu.id, "2026-11-03", "08:00", 10);
      expect(await met()).toEqual({ sent: [], lines: 0 });
      await train(manu.id, "2026-11-03", "18:00", 10);
      expect(await met()).toEqual({ sent: [2], lines: 1 });
      await train(manu.id, "2026-11-03", "20:00", 30);
      expect(await met()).toEqual({ sent: [2], lines: 1 });
    });
  });

  it("editar una actividad no notifica", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    await groupWith("Los Bravos", [manu.id, lucio.id]);
    const { activityId } = await train(manu.id, "2026-11-02");
    await prisma.notification.deleteMany();
    await updateActivity(manu.id, activityId, {
      clientRequestId: randomUUID(),
      activityCategoryId: catId,
      localDate: "2026-11-02",
      localTime: "19:00",
      durationMinutes: 60,
      exercises: [],
    });
    expect(await prisma.notification.count()).toBe(0);
  });

  it("objetivo semanal cumplido (objetivo del usuario sin temporada)", async () => {
    const manu = await prisma.user.create({ data: { email: "m@t.com", passwordHash: "x", name: "Manu", timezone: TZ, weeklyGoal: 2 } });
    const lucio = await user("Lucio");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    await train(manu.id, "2026-11-02");
    await train(manu.id, "2026-11-03");
    await train(manu.id, "2026-11-04");
    const rows = await notifs({ type: "weekly_goal_met" });
    expect(rows.map((r) => r.dedupeKey)).toEqual([`goal:${g.id}:2026-11-02:${manu.id}:${lucio.id}`]);
  });

  describe("sin temporada, el grupo se entera cuando \"Tu semana\" dice cumplida", () => {
    /** Ana, con objetivo 3 desde siempre, y Beto, que comparte un grupo sin temporada. */
    async function pair(groupTz = TZ, goal = 3) {
      const ana = await prisma.user.create({ data: { email: "ana@t.com", passwordHash: "x", name: "Ana", timezone: TZ, weeklyGoal: goal } });
      const beto = await user("Beto");
      await prisma.userWeeklyGoal.create({ data: { userId: ana.id, effectiveFrom: "1970-01-05", goal } });
      const g = await groupWith("Los Bravos", [ana.id, beto.id]);
      await prisma.group.update({ where: { id: g.id }, data: { timezone: groupTz } });
      const state = async () => {
        const { thisWeek } = await getUserStats(ana.id);
        const sent = await prisma.notification.findMany({ where: { type: "weekly_goal_met", recipientId: beto.id }, select: { data: true } });
        return { done: thisWeek.done, goal: thisWeek.goal, sent: sent.map((n) => (n.data as { goal: number }).goal) };
      };
      return { ana, state };
    }

    it("sube el objetivo de 3 a 5 a mitad de semana: el tercer día avisa", async () => {
      vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
      const { ana, state } = await pair();
      await train(ana.id, "2026-11-02");
      await train(ana.id, "2026-11-03");
      await setWeeklyGoal(ana.id, 5);
      expect(await state()).toEqual({ done: 2, goal: 3, sent: [] });
      await train(ana.id, "2026-11-04", "09:00");
      expect(await state()).toEqual({ done: 3, goal: 3, sent: [3] });
    });

    it("lo baja de 3 a 2: el segundo día todavía no avisa", async () => {
      vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
      const { ana, state } = await pair();
      await train(ana.id, "2026-11-02");
      await setWeeklyGoal(ana.id, 2);
      await train(ana.id, "2026-11-03");
      expect(await state()).toEqual({ done: 2, goal: 3, sent: [] });
    });

    it("dos en un día: antes del corte cumplen y avisa; después son un día y no", async () => {
      const { ana, state } = await pair(TZ, 2);
      vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
      await train(ana.id, "2026-11-03", "08:00");
      await train(ana.id, "2026-11-03", "19:00");
      expect(await state()).toEqual({ done: 1, goal: 2, sent: [] });
      await prisma.activity.deleteMany();
      vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "");
      await train(ana.id, "2026-11-03", "08:00");
      await train(ana.id, "2026-11-03", "19:00");
      expect(await state()).toEqual({ done: 2, goal: 2, sent: [2] });
    });

    it("la semana es la de su zona, no la del grupo", async () => {
      vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-10-26");
      const { ana, state } = await pair("Pacific/Auckland", 2);
      // Domingo 1/11 a la noche en Buenos Aires: en Auckland ya es lunes 2.
      await train(ana.id, "2026-11-01", "20:00");
      await train(ana.id, "2026-11-02");
      expect(await state()).toEqual({ done: 1, goal: 2, sent: [] });
    });
  });

  it("con temporada manda el objetivo de la temporada, en días", async () => {
    const [manu, lucio] = [await user("Manu"), await user("Lucio")]; // objetivo propio: 3
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-29"), weeklyGoal: 2,
        members: { create: [{ userId: manu.id }, { userId: lucio.id }] },
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    });
    await train(manu.id, "2026-11-02", "08:00");
    await train(manu.id, "2026-11-02", "19:00");
    expect(await notifs({ type: "weekly_goal_met" })).toHaveLength(0);
    await train(manu.id, "2026-11-03");
    expect(await notifs({ type: "weekly_goal_met" })).toHaveLength(1);
  });

  it("quien entra a la temporada con este entrenamiento ya se mide con el objetivo de la temporada", async () => {
    const [manu, lucio] = [await user("Manu"), await user("Lucio")]; // objetivo propio: 3
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-29"), weeklyGoal: 1,
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] }, // sin filas de `SeasonMember`
      },
    });
    await train(manu.id, "2026-11-03");
    expect((await notifs({ type: "weekly_goal_met" })).map((n) => n.recipientId)).toEqual([lucio.id]);
  });

  it("\"Un amigo entrenó\" dice lo que escribió en \"Otra\", tal cual y en una línea", async () => {
    const [ana, beto] = [await user("Ana"), await user("Beto")];
    await prisma.follow.createMany({ data: [{ followerId: ana.id, followingId: beto.id }, { followerId: beto.id, followingId: ana.id }] });
    const other = await prisma.activityCategory.create({ data: { slug: "other", name: "Otra" } });
    await createActivity(ana.id, {
      clientRequestId: randomUUID(), activityCategoryId: other.id, customCategoryName: "<b>Fútbol</b>\ncon amigos",
      localDate: "2026-11-03", localTime: "18:00", durationMinutes: 45, exercises: [],
    });
    const n = await prisma.notification.findFirstOrThrow({ where: { type: "friend_workout", recipientId: beto.id } });
    expect(n.data).toMatchObject({ categoryName: "<b>Fútbol</b> con amigos" });
  });

  it("te pasaron en el ranking y racha (con temporada)", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    const s = await prisma.season.create({
      data: {
        groupId: g.id,
        name: "Temporada Verano",
        startDate: localDateToDbDate("2026-11-02"),
        endDate: localDateToDbDate("2026-11-29"),
        weeklyGoal: 2,
        members: { create: [{ userId: manu.id }, { userId: lucio.id }] },
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    });
    await train(lucio.id, "2026-11-02");
    await train(manu.id, "2026-11-03", "18:00", 30);
    await train(manu.id, "2026-11-04", "18:00", 30); // Manu: 2 días + objetivo → pasa a Lucio
    const over = await notifs({ type: "rank_overtaken" });
    expect(over).toHaveLength(1);
    expect(over[0]).toMatchObject({ recipientId: lucio.id, actorId: manu.id });
    expect(over[0].dedupeKey).toBe(`overtaken:${s.id}:${manu.id}:${lucio.id}:2026-11-02`);
  });

  it("a un descalificado no le llegan las novedades de la temporada", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    const caro = await user("Caro");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id, caro.id]);
    for (const u of [lucio, caro]) await optIn(u.id, "streak_milestone"); // nace apagada
    await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", weeklyGoal: 1,
        startDate: localDateToDbDate("2026-10-12"), endDate: localDateToDbDate("2026-11-29"),
        // Descalificado con la temporada cerrada y después reabierta: sigue en el grupo, sin `leftAt`.
        members: { create: [{ userId: manu.id }, { userId: caro.id }, { userId: lucio.id, disqualifiedAt: NOW }] },
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    });
    for (const day of ["20", "27"]) {
      await prisma.activity.create({ data: { userId: manu.id, activityCategoryId: catId, startedAt: new Date(`2026-10-${day}T21:00:00Z`), durationMinutes: 45 } });
    }
    await train(manu.id, "2026-11-03");
    expect((await notifs({ type: "streak_milestone" })).map((n) => n.recipientId)).toEqual([caro.id]);
  });

  it("«te pasó» no le llega a quien se fue, aunque su foto tenga puntos", async () => {
    const [manu, lucio, caro] = [await user("Manu"), await user("Lucio"), await user("Caro")];
    const g = await groupWith("Los Bravos", [manu.id, lucio.id, caro.id]);
    const s = await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", weeklyGoal: 2,
        startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-29"),
        categories: { create: [{ activityCategoryId: catId, weight: 1 }] },
      },
    });
    await train(lucio.id, "2026-11-02");
    await train(caro.id, "2026-11-02");
    await prisma.seasonMember.updateMany({ where: { seasonId: s.id, userId: lucio.id }, data: { leftAt: NOW } });
    await prisma.groupMember.updateMany({ where: { groupId: g.id, userId: lucio.id }, data: { leftAt: NOW } });
    await prisma.seasonStanding.updateMany({ where: { seasonId: s.id, userId: lucio.id }, data: { state: "left" } });
    await train(manu.id, "2026-11-03", "18:00", 30);
    await train(manu.id, "2026-11-04", "18:00", 30);
    expect((await notifs({ type: "rank_overtaken" })).map((n) => n.recipientId)).toEqual([caro.id]);
  });

  it("dedupe: la misma clave no duplica", async () => {
    const manu = await user("Manu");
    const input = { recipientIds: [manu.id], type: "new_follower" as const, actorId: manu.id, dedupeKey: (r: string) => `test:${r}` };
    await notify(input);
    await notify(input);
    expect(await prisma.notification.count()).toBe(1);
  });

  it("claves de más de 191 caracteres se acortan de forma estable", async () => {
    const manu = await user("Manu");
    const long = "x".repeat(300);
    await notify({ recipientIds: [manu.id], type: "new_follower", dedupeKey: () => long });
    await notify({ recipientIds: [manu.id], type: "new_follower", dedupeKey: () => long });
    const rows = await prisma.notification.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].dedupeKey.length).toBeLessThanOrEqual(191);
  });

  it("inApp=false no crea la notificación", async () => {
    const manu = await prisma.user.create({ data: { email: "m@t.com", passwordHash: "x", name: "Manu", timezone: TZ, weeklyGoal: 1 } });
    const lucio = await user("Lucio");
    await groupWith("Los Bravos", [manu.id, lucio.id]);
    await prisma.notificationPreference.create({ data: { userId: lucio.id, type: "weekly_goal_met", inApp: false } });
    await train(manu.id, "2026-11-02");
    expect(await prisma.notification.count({ where: { type: "weekly_goal_met" } })).toBe(0);
  });

  it("un miembro que se fue del grupo no recibe", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    await optIn(lucio.id, "first_workout_of_week");
    await prisma.groupMember.update({ where: { groupId_userId: { groupId: g.id, userId: lucio.id } }, data: { leftAt: new Date() } });
    await train(manu.id, "2026-11-02");
    expect(await prisma.notification.count()).toBe(0);
  });
});

describe("temporadas (integración)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("resultados publicados: notifica al grupo una sola vez; sin publicar no hace nada", async () => {
    const manu = await user("Manu");
    const lucio = await user("Lucio");
    const g = await groupWith("Los Bravos", [manu.id, lucio.id]);
    const s = await prisma.season.create({
      data: { groupId: g.id, name: "Verano", startDate: localDateToDbDate("2026-10-01"), endDate: localDateToDbDate("2026-10-31") },
    });
    await emitSeasonPublished(s.id);
    expect(await prisma.notification.count()).toBe(0);
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: NOW, resultsPublishedAt: NOW } });
    await emitRecentlyPublishedSeasons(new Date(NOW.getTime() + 3600_000));
    await emitSeasonPublished(s.id);
    const rows = await notifs({ type: "season_results_published" });
    expect(rows.map((r) => r.recipientId).sort()).toEqual([manu.id, lucio.id].sort());
  });

  it("temporadas que empiezan hoy en la zona del grupo", async () => {
    const manu = await user("Manu");
    const g = await groupWith("Los Bravos", [manu.id]);
    const today = await prisma.season.create({
      data: { groupId: g.id, name: "Hoy", startDate: localDateToDbDate("2026-11-04"), endDate: localDateToDbDate("2026-11-30") },
    });
    await prisma.season.create({
      data: { groupId: g.id, name: "Mañana", startDate: localDateToDbDate("2026-11-05"), endDate: localDateToDbDate("2026-11-30") },
    });
    expect(await emitDueSeasonStarts(NOW)).toEqual([today.id]);
    await emitDueSeasonStarts(NOW);
    expect(await notifs({ type: "season_started" })).toHaveLength(1);
  });
});
