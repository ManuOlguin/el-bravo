/**
 * Lo tapado no viaja (R5). Cada lectura que puede llevar puntos o puestos se prueba en los tres modos, en los cinco
 * momentos de una temporada y con cada clase de persona. Si sumás una pantalla con puntos, sumala a `SURFACES`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import {
  AWARD_VALUE, MACA_ACTIVITY_POINTS, MACA_WEEK_POINTS, MOMENTS, NOW, POINTS, TZ, blindSeason, leaked, momentNow, rankedIds, tableOrders, type BlindName, type Moment,
} from "@/tests/setup/blind-season";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn, revalidatePath: vi.fn() }));
vi.mock("@/src/server/activities/service", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/service")>()),
  updateActivity: vi.fn(),
  deleteActivity: vi.fn(),
}));

import { getGroupFeed, getGroupPageData } from "@/src/features/group/page-data";
import { getMyGroups } from "@/src/features/group/my-groups";
import { getHomeSeasons } from "@/src/features/home/queries";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { getWorkoutPoints, getWorkoutTotals } from "@/src/features/workout/server/points";
import { getWorkoutCelebration } from "@/src/features/workout/server/celebration";
import { deleteActivity, updateActivity } from "@/src/server/activities/service";
import { deleteActivityAction, updateActivityAction } from "@/src/server/actions/activities";
import { previewDisqualificationAction, previewUndoDisqualificationAction } from "@/src/server/actions/groups";
import { AuthError } from "@/src/server/auth/errors";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { getPublicGroupPreview } from "@/src/server/groups/public-preview";
import type { EmailMessage } from "@/src/server/notifications/email";
import { sendPendingEmails, sendWeeklyDigests } from "@/src/server/notifications/email";
import { emitActivityNotifications } from "@/src/server/notifications/emit";
import { getFriendsFeed } from "@/src/server/social/feed";
import { getPublicProfile } from "@/src/server/social/profile";
import { getWorkoutHistory } from "@/src/server/stats/history";
import { getAwardLeaders } from "./award-leaders";
import { standingsView, visibleActivityPoints, visibleScoringEffects } from "./visibility";

type Mode = "all" | "chase" | "hidden";
type Viewer = "fede" | "flor" | "juli" | "leo" | "outsider" | "nadie";
type Ctx = Awaited<ReturnType<typeof blindSeason>> & { now: Date };
const MODES: Mode[] = ["all", "chase", "hidden"];
const VIEWERS: Viewer[] = ["fede", "flor", "juli", "leo", "outsider", "nadie"];
const EVERYONE = Object.keys(POINTS) as BlindName[];

/** A quiénes les puede ver los puntos y el puesto cada persona. Es la spec escrita como tabla. */
function visible(mode: Mode, moment: Moment, viewer: Viewer): { points: BlindName[]; ranks: BlindName[]; all: boolean } {
  const nobody = { points: [], ranks: [], all: false };
  if (viewer === "juli" || viewer === "outsider" || viewer === "nadie") return nobody; // se fue, la sigue desde afuera, o sin sesión
  const all = moment === "published" || (moment === "opened" && viewer === "flor") || (moment === "live" && mode === "all");
  // Los puntos de Leo, descalificado, no los ve nadie: ni él.
  if (all) return { points: EVERYONE.filter((n) => n !== "leo"), ranks: EVERYONE.filter((n) => n !== "juli" && n !== "leo"), all };
  if (viewer === "leo") return nobody;
  if (moment !== "live" || mode === "hidden") return { ...nobody, points: moment === "live" ? [viewer] : [] };
  const chase: BlindName[] = viewer === "fede" ? ["fede", "nacho"] : ["flor"]; // Flor va primera: no tiene a nadie arriba
  return { points: chase, ranks: chase, all: false };
}

/** Quien no es del grupo recibe un error de permisos: eso también es no ver nada. */
const orNothing = (p: Promise<unknown>) =>
  p.catch((e: unknown) => {
    if (e instanceof AuthError) return null;
    throw e;
  });

/** Maca cumple su semana con ese entrenamiento. Va aparte de `blindSeason`: ahí la semana todavía está abierta. */
const macaMeetsWeek = (c: Pick<Ctx, "season" | "users">) =>
  prisma.scoreEntry.create({
    data: { seasonId: c.season.id, userId: c.users.maca.id, kind: "weekly_goal", weekKey: "2026-11-09", points: MACA_WEEK_POINTS, detail: { days: 1, target: 1 } },
  });

/** Las acciones no reciben a quien mira: lo leen de la sesión. */
async function as(userId: string) {
  const { email } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId, email, ver: 0 }));
}

const previewAs = async (viewerId: string, run: () => Promise<unknown>) => {
  if (!viewerId) return null;
  await as(viewerId);
  return run();
};

const SURFACES: Record<string, (c: Ctx, viewerId: string) => Promise<unknown>> = {
  tabla: (c, v) => standingsView({ seasonId: c.season.id, viewerId: v, now: c.now }),
  grupo: (c, v) => getGroupPageData(c.group.id, { id: v, timezone: TZ }, { now: c.now }),
  "actividad del grupo": (c, v) => getGroupFeed(c.group.id, v, { now: c.now }),
  temporada: (c, v) => getSeasonPageData(c.group.id, c.season.id, { id: v, timezone: TZ }, { now: c.now }),
  "mis grupos": (c, v) => getMyGroups(v, c.now),
  inicio: (c, v) => getHomeSeasons(v, { now: c.now }),
  "actividad de Inicio": (c, v) => getFriendsFeed(v, { limit: 20 }),
  perfil: (c, v) => getPublicProfile(v, c.users.maca.id),
  "entrenamiento, de dónde salió": (c, v) => getWorkoutPoints(c.activity.id, v),
  "entrenamiento ajeno": (c, v) => getWorkoutTotals(c.activity.id, v, c.now),
  "puntos por entrenamiento": (c, v) => visibleActivityPoints(v, [c.activity.id], c.now),
  historial: (c, v) => getWorkoutHistory(v),
  "vista previa pública del grupo": (c) => getPublicGroupPreview("ABCD2345", c.now),
  "vista previa de anular los puntos": async (c, v) => previewAs(v, () => previewDisqualificationAction(c.season.id, c.users.maca.id)),
  "vista previa de anular a quien se fue": async (c, v) => previewAs(v, () => previewDisqualificationAction(c.season.id, c.users.juli.id)),
  "vista previa de devolver los puntos": async (c, v) => previewAs(v, () => previewUndoDisqualificationAction(c.season.id, c.users.leo.id)),
};

beforeEach(async () => {
  await resetDb();
  resetNextMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each(MODES)("lo tapado no viaja: modo %s", (mode) => {
  it.each(MOMENTS)("%s", async (moment) => {
    const c: Ctx = { ...(await blindSeason(mode, moment)), now: momentNow(moment) };
    await macaMeetsWeek(c);
    // Actividad de Inicio, perfil e historial no reciben la hora: sin esto, "en juego" se leería como terminada.
    vi.useFakeTimers({ toFake: ["Date"], now: c.now });
    const nameOf = new Map(EVERYONE.map((n) => [c.users[n].id, n]));
    for (const viewer of VIEWERS) {
      const viewerId = viewer === "nadie" ? "" : viewer === "outsider" ? c.outsider.id : c.users[viewer].id;
      const can = visible(mode, moment, viewer);
      const forbidden = [
        ...EVERYONE.filter((n) => !can.points.includes(n)).map((n) => POINTS[n]),
        ...(can.all ? [] : [MACA_ACTIVITY_POINTS, MACA_WEEK_POINTS, AWARD_VALUE]),
      ];
      for (const [surface, read] of Object.entries(SURFACES)) {
        const at = `${surface}, mira ${viewer}`;
        const payload = await orNothing(read(c, viewerId));
        expect(leaked(payload, forbidden), `puntos en ${at}`).toEqual([]);
        const ranked = rankedIds(payload, viewerId).map((id) => nameOf.get(id) ?? "nadie");
        expect(ranked.filter((n) => !can.ranks.includes(n as BlindName)), `puestos en ${at}`).toEqual([]);
        // Tapada, el orden también cuenta: una lista ordenada por puntos dice quién va ganando.
        if (mode === "hidden" && moment === "live") {
          for (const names of tableOrders(payload)) expect(names, `orden en ${at}`).toEqual([...names].sort((a, b) => a.localeCompare(b, "es")));
        }
      }
      // Y lo que sí se puede ver, está: un test que nunca encuentra nada no prueba nada.
      const table = await standingsView({ seasonId: c.season.id, viewerId, now: c.now });
      expect(leaked(table, Object.values(POINTS)), `la tabla de ${viewer}`).toEqual(can.points.map((n) => POINTS[n]).sort((a, b) => b - a));
      if (mode === "hidden" && moment === "live" && can.points.length) expect(tableOrders(table)[0]).toEqual(["Fede", "Flor", "Maca", "Nacho"]);
      expect(table.sealed, `sellada para ${viewer}`).toBe(can.points.length === 0 && !(viewer === "leo" && moment === "live"));
      expect(table.revealed, `destapada para ${viewer}`).toBe(can.all && moment !== "live");
    }
  });
});

/** Lo que pasó cuando Fede guardó un entrenamiento y le ganó el puesto a Maca. */
async function fedeTrains(c: Ctx) {
  await prisma.activity.update({ where: { id: c.activity.id }, data: { userId: c.users.fede.id } });
  await prisma.scoreEntry.updateMany({ where: { activityId: c.activity.id }, data: { userId: c.users.fede.id } });
  const activity = await prisma.activity.findUniqueOrThrow({ where: { id: c.activity.id } });
  const effect = {
    seasonId: c.season.id, seasonName: "Verano", groupId: c.group.id, groupName: "Los Bravos",
    activityPoints: MACA_ACTIVITY_POINTS, activityReason: null, totalBefore: POINTS.fede - MACA_ACTIVITY_POINTS, totalAfter: POINTS.fede, rankBefore: 4, rankAfter: 3,
  };
  return { activity, effect };
}

describe.each(MODES)("al guardar un entrenamiento: modo %s", (mode) => {
  it.each(MOMENTS)("festejo y efectos, %s", async (moment) => {
    const c: Ctx = { ...(await blindSeason(mode, moment)), now: momentNow(moment) };
    const { effect } = await fedeTrains(c);
    vi.useFakeTimers({ toFake: ["Date"], now: c.now });
    const [seen] = await visibleScoringEffects([effect], c.now);
    const celebration = await getWorkoutCelebration(c.users.fede.id, c.activity.id, [seen]);
    const can = visible(mode, moment, "fede");
    const payload = { seen, celebration };
    expect(leaked(payload, EVERYONE.filter((n) => !can.points.includes(n)).map((n) => POINTS[n]))).toEqual([]);
    const ranked = rankedIds(payload, c.users.fede.id);
    if (!can.ranks.includes("fede")) expect(ranked).toEqual([]);
    expect(seen.totalAfter - seen.totalBefore).toBe(MACA_ACTIVITY_POINTS); // lo tuyo se festeja siempre
    if (moment === "live" && mode !== "hidden") expect(celebration.standings[0]).toMatchObject(mode === "all" ? { passed: ["Maca"], place: null } : { rows: [], passed: [], place: { passed: "Maca", above: { gap: 8896 } } });
  });

  it.each(MOMENTS)("lo que devuelven editar y borrar, %s", async (moment) => {
    const c: Ctx = { ...(await blindSeason(mode, moment)), now: momentNow(moment) };
    const { effect } = await fedeTrains(c);
    vi.useFakeTimers({ toFake: ["Date"], now: c.now });
    await as(c.users.fede.id);
    // El servicio va simulado: el recálculo de verdad cambiaría los números que se buscan.
    vi.mocked(updateActivity).mockResolvedValue({ effects: { scoring: [effect], badges: [] } });
    vi.mocked(deleteActivity).mockResolvedValue({ effects: { scoring: [effect], badges: [] } });
    const edited = await updateActivityAction(c.activity.id, {
      clientRequestId: "req-fuga-1", activityCategoryId: c.gym.id, localDate: "2026-11-10", localTime: "18:00", durationMinutes: 45, notes: null, routineId: null, exercises: [],
    });
    const can = visible(mode, moment, "fede");
    for (const r of [edited, await deleteActivityAction(c.activity.id)]) {
      if (!r.ok) throw new Error(r.error);
      expect(leaked(r, EVERYONE.filter((n) => !can.points.includes(n)).map((n) => POINTS[n]))).toEqual([]);
      if (!can.ranks.includes("fede")) expect(rankedIds(r, c.users.fede.id)).toEqual([]);
    }
  });

  it.each(MOMENTS)("notificaciones y correos, %s", async (moment) => {
    const c: Ctx = { ...(await blindSeason(mode, moment)), now: momentNow(moment) };
    const { activity, effect } = await fedeTrains(c);
    await prisma.notificationPreference.createMany({
      data: EVERYONE.flatMap((n) => (["rank_overtaken", "rival_close"] as const).map((type) => ({ userId: c.users[n].id, type, inApp: true, push: false, email: true }))),
    });
    await emitActivityNotifications({ userId: c.users.fede.id, before: null, after: activity }, { scoring: [effect], badges: [] }, { now: c.now });
    await prisma.notification.updateMany({ data: { createdAt: c.now } });
    const sent = await prisma.notification.findMany();
    const mail: EmailMessage[] = [];
    const sender = async (m: EmailMessage) => void mail.push(m);
    await sendPendingEmails(new Date(c.now.getTime() + 60_000), { sender });
    await sendWeeklyDigests(new Date(c.now.getTime() + 7 * 86_400_000), { sender });

    const type = (t: string) => sent.filter((n) => n.type === t).map((n) => n.recipientId);
    expect(type("rank_overtaken")).toEqual(moment === "live" && mode !== "hidden" ? [c.users.maca.id] : []);
    if (moment !== "live" || mode !== "all") {
      expect(leaked(sent, Object.values(POINTS))).toEqual([]);
      expect(sent.map((n) => rankedIds(n.data, n.recipientId)).flat()).toEqual([]);
    }
    for (const n of ["flor", "nacho", "maca", "fede", "juli"] as const) {
      const text = JSON.stringify(mail.filter((m) => m.to === c.users[n].email));
      const viewer = n === "juli" ? "juli" : n === "flor" ? "flor" : "fede";
      const can = visible(mode, moment, viewer);
      const own = viewer === n || can.all ? POINTS[n] : can.points.length ? POINTS[n] : null;
      // El correo nunca dice los puntos de otra persona, ni con todo a la vista: solo los tuyos y la distancia.
      expect(leaked(text, EVERYONE.filter((x) => x !== n || own === null).map((x) => POINTS[x])), `correo de ${n}`).toEqual([]);
      // Los colores del correo (`#1f2221`) no son puestos.
      if (moment !== "live" || mode === "hidden") expect(text.replace(/#[0-9a-f]{6}\b/g, ""), `puesto en el correo de ${n}`).not.toMatch(/#\d|\d\.º/);
    }
  });
});

describe("lo que se ve siempre", () => {
  it("con los puntos tapados, la semana de los demás se ve; sus totales, no", async () => {
    const { season, users } = await blindSeason("hidden");
    const v = await standingsView({ seasonId: season.id, viewerId: users.fede.id, now: NOW });
    expect(v.rows.map((r) => r.who.name)).toEqual(["Fede", "Flor", "Maca", "Nacho"]);
    expect(v.rows[2]).toMatchObject({ weekDays: 1, weeksMet: [false, false], points: null, rank: null, totalDays: null, stats: null });
    expect(v.me).toMatchObject({ points: POINTS.fede, rank: null, totalDays: 7, stats: { minutes: 400 } });
  });

  it("los puntos de tus entrenamientos son tuyos en cualquier modo y momento", async () => {
    for (const mode of MODES) {
      for (const moment of ["live", "closed"] as const) {
        await resetDb();
        const { users, activity } = await blindSeason(mode, moment);
        const now = momentNow(moment);
        expect((await getWorkoutPoints(activity.id, users.maca.id))[0].total).toBe(MACA_ACTIVITY_POINTS);
        expect((await visibleActivityPoints(users.maca.id, [activity.id], now)).get(activity.id)?.[0].points).toBe(MACA_ACTIVITY_POINTS);
        expect((await getWorkoutHistory(users.maca.id)).items[0].points[0].points).toBe(MACA_ACTIVITY_POINTS);
      }
    }
  });

  it("en Actividad, la semana cumplida va en su fila: con los puntos tapados dice que la cumplió, no cuánto le dio", async () => {
    const week = async (c: Awaited<ReturnType<typeof blindSeason>>, viewerId: string, moment: Moment) =>
      (await getGroupFeed(c.group.id, viewerId, { now: momentNow(moment) })).items[0];
    for (const mode of MODES) {
      for (const moment of MOMENTS) {
        await resetDb();
        const c = await blindSeason(mode, moment);
        await macaMeetsWeek(c);
        const open = moment === "published" || (moment === "live" && mode === "all");
        const hidden = { met: true, points: null, bonus: null, seasonName: "Verano" };
        const shown = { ...hidden, points: MACA_WEEK_POINTS, bonus: 0 };
        for (const n of ["fede", "leo"] as const) expect(await week(c, c.users[n].id, moment), `${n}, ${mode}, ${moment}`).toMatchObject({ points: open ? MACA_ACTIVITY_POINTS : null, week: open ? shown : hidden });
        expect(await week(c, c.users.maca.id, moment)).toMatchObject({ points: MACA_ACTIVITY_POINTS, week: shown });
        for (const id of [c.users.juli.id, c.outsider.id, ""]) await expect(week(c, id, moment)).rejects.toBeInstanceOf(AuthError);
      }
    }
  });

  it("quien recién entró: su puesto se dice solo con los puntos a la vista", async () => {
    for (const mode of MODES) {
      await resetDb();
      const { group, users } = await blindSeason(mode);
      const { feed } = await getGroupPageData(group.id, { id: users.fede.id, timezone: TZ }, { now: NOW });
      expect(feed.joins).toMatchObject([{ user: { id: users.maca.id }, rank: mode === "all" ? 4 : null }]);
    }
  });

  it("sin sesión no hay a quién mostrarle nada", async () => {
    const { season, activity } = await blindSeason("all", "published");
    expect(await standingsView({ seasonId: season.id, viewerId: "", now: momentNow("published") })).toMatchObject({ sealed: true, rows: [], me: null });
    expect(await getWorkoutPoints(activity.id, "")).toEqual([]);
    expect(await getWorkoutTotals(activity.id, "", momentNow("published"))).toEqual([]);
    expect(await prisma.season.count()).toBe(1);
  });

  it("de un entrenamiento ajeno, la temporada y el grupo se nombran solo a quien está en ese grupo", async () => {
    const { users, outsider, activity } = await blindSeason("all");
    const see = (viewerId: string) => getWorkoutTotals(activity.id, viewerId, NOW);
    expect(await see(users.fede.id)).toMatchObject([{ seasonName: "Verano", groupName: "Los Bravos", total: MACA_ACTIVITY_POINTS }]);
    expect(await see(users.leo.id)).toHaveLength(1); // descalificado, pero del grupo
    for (const id of [outsider.id, users.juli.id, ""]) expect(await see(id)).toEqual([]);
  });

  it("quién va ganando sale solo con los puntos a la vista, aunque la base diga que sí", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    for (const mode of MODES) {
      await resetDb();
      const { season } = await blindSeason(mode);
      await prisma.season.update({ where: { id: season.id }, data: { showAwards: true, showAwardLeaders: true } });
      await prisma.seasonAward.createMany({ data: [{ seasonId: season.id, awardType: "longest_session", bonusPoints: 0 }], skipDuplicates: true });
      expect((await getAwardLeaders(season.id)).length > 0, mode).toBe(mode === "all");
    }
  });
});
