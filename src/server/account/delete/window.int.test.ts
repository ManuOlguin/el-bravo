import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { getGroupFeed, getGroupPageData } from "@/src/features/group/page-data";
import { getMyGroups } from "@/src/features/group/my-groups";
import { getFriendsTrainedToday, getHomeRoutines } from "@/src/features/home/queries";
import { getMutualFollowers } from "@/src/features/profile/data";
import { getAudience } from "@/src/features/workout/server/audience";
import { getWorkoutDetail } from "@/src/features/workout/server/queries";
import { leaveGroup, transferGroupOwnership } from "@/src/server/groups/membership";
import { listNotifications } from "@/src/server/notifications/queries";
import { getPublicRoutine, listPublicRoutines } from "@/src/server/routines/service";
import { finalizeSeason, recomputeSeason, reopenSeason } from "@/src/server/scoring";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { standingsView } from "@/src/server/seasons/visibility";
import { getFriendsFeed } from "@/src/server/social/feed";
import { getFollowSuggestions, listFollowers, listFollowing, listFriends, searchUsers } from "@/src/server/social/follows";
import { getPublicProfile } from "@/src/server/social/profile";
import { canViewUserActivities, getReactionSummaries, toggleReaction } from "@/src/server/social/reactions";
import { closeAccount, finishDeletedAccount } from "./index";
import { addPhoto, makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train, TZ } from "./testing/fixtures";
import { resetStorageMock } from "./testing/storage-mock";

/** Un nombre que no aparece en ningún otro dato de prueba. */
const NAME = "Zulma-Quirquincho";
const LATER = new Date("2026-12-10T15:00:00Z");

beforeEach(async () => {
  await resetDb();
  resetStorageMock();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** Ana entrenó hoy con foto y comparte grupo, seguimiento, reacciones y rutinas con Beto, que es quien mira. */
async function world() {
  const [ana, beto] = [await makeUser(NAME, { photoUrl: "https://media.test/avatars/x/cara.webp" }), await makeUser("Beto")];
  const dani = await makeUser("Dani"); // Ana la sigue y Beto no: Ana es una seguidora en común
  const cat = await makeCategory();
  const group = await makeGroup("G", [beto.id, ana.id]);
  const season = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-29", bonus: 50 });
  const [hers] = await train(ana.id, cat.id, "2026-11-11", 1);
  await prisma.activity.update({ where: { id: hers.id }, data: { startedAt: new Date("2026-11-11T12:00:00Z"), createdAt: new Date("2026-11-11T12:00:00Z") } });
  await train(ana.id, cat.id, MONDAY, 5);
  const [his] = await train(beto.id, cat.id, MONDAY, 2);
  await addPhoto(hers.id);
  await prisma.follow.createMany({ data: [{ followerId: ana.id, followingId: beto.id }, { followerId: beto.id, followingId: ana.id }, { followerId: ana.id, followingId: dani.id }] });
  await prisma.reaction.createMany({ data: [{ userId: ana.id, activityId: his.id, emoji: "fire" }, { userId: beto.id, activityId: hers.id, emoji: "fire" }] });
  const routine = await prisma.routine.create({ data: { userId: ana.id, name: "Piernas", visibility: "public" } });
  await prisma.routine.create({ data: { userId: beto.id, name: "Copia", copiedFromRoutineId: routine.id, copiedFromUserName: NAME } });
  await prisma.notification.create({ data: { recipientId: beto.id, actorId: ana.id, activityId: his.id, type: "reaction_received", data: { emoji: "🔥" }, dedupeKey: "1" } });
  await recomputeSeason(season.id, { now: NOW });
  return { ana, beto, dani, cat, group, season, hers, his, routine };
}
type World = Awaited<ReturnType<typeof world>>;

/** Cada lectura que muestra algo de otra persona, vista por Beto: `true` si aparece Ana o algo suyo. */
async function visible({ ana, beto, dani, group, hers, his, routine }: World) {
  const viewer = { id: beto.id, timezone: TZ };
  const has = (value: unknown) => JSON.stringify(value).includes(ana.id);
  const page = await getGroupPageData(group.id, viewer, { now: NOW });
  return {
    groupFeed: has((await getGroupFeed(group.id, beto.id)).items),
    groupFeedInPage: has(page.feed),
    groupMembers: has(page.group.members),
    trainedToday: has((await getMyGroups(beto.id, NOW)).map((g) => g.trainedToday)),
    friendsFeed: has((await getFriendsFeed(beto.id, {})).items),
    friendsTrainedToday: (await getFriendsTrainedToday(beto.id, { now: NOW, tz: TZ })).length > 0,
    canView: await canViewUserActivities(beto.id, ana.id),
    canReact: await toggleReaction(beto.id, hers.id, "💪").then(() => true, () => false),
    workoutDetail: (await getWorkoutDetail(hers.id)) !== null,
    reactionsGiven: has([...(await getReactionSummaries([his.id], beto.id)).values()]),
    profile: (await getPublicProfile(beto.id, ana.id)) !== null,
    search: (await searchUsers(beto.id, NAME)).length > 0,
    suggestions: has(await getFollowSuggestions(beto.id)),
    followers: has(await listFollowers(beto.id)),
    following: has(await listFollowing(beto.id)),
    friends: has(await listFriends(beto.id)),
    mutualFollowers: has(await getMutualFollowers(beto.id, dani.id)),
    audience: has(await getAudience(beto.id)),
    publicRoutines: (await listPublicRoutines(ana.id)).length > 0,
    routine: await getPublicRoutine(beto.id, routine.id).then(() => true, () => false),
    copiedFrom: (await getHomeRoutines(beto.id, { now: NOW, tz: TZ })).all.some((r) => r.copiedFrom !== null),
    notifications: has(await listNotifications(beto.id)),
  };
}

describe("si se corta apenas cerrada la cuenta", () => {
  it("ninguna lectura muestra lo suyo", async () => {
    const w = await world();
    const before = await visible(w);
    // Control: todas ven a Ana antes, salvo las sugerencias: Beto la sigue, y recién deja de seguirla al cerrarse la cuenta.
    expect(Object.entries(before).filter(([, seen]) => !seen).map(([name]) => name)).toEqual(["suggestions"]);

    await closeAccount(w.ana.id, NOW);
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(6); // la limpieza no corrió

    expect(Object.entries(await visible(w)).filter(([, seen]) => seen).map(([name]) => name)).toEqual([]);
    expect(await canViewUserActivities(w.ana.id, w.ana.id)).toBe(false);
  });

  it("la tabla la muestra como cuenta eliminada, sin foto ni link", async () => {
    const w = await world();
    await closeAccount(w.ana.id, NOW);
    const view = await standingsView({ seasonId: w.season.id, viewerId: w.beto.id, now: NOW });
    const row = [...view.rows, ...view.inactive].find((r) => r.userId === w.ana.id)!;
    expect(row).toMatchObject({ hasProfile: false, who: { name: "Cuenta eliminada", photoUrl: null } });
    expect(JSON.stringify(view)).not.toContain(NAME);
  });

  it("no se le puede pasar el grupo, ni lo hereda si queda otra persona", async () => {
    const w = await world();
    const caro = await makeUser("Caro");
    await prisma.groupMember.create({ data: { groupId: w.group.id, userId: caro.id, role: "member", joinedAt: new Date("2027-01-01T00:00:00Z") } });
    await prisma.groupMember.updateMany({ where: { userId: w.ana.id }, data: { role: "admin" } });
    await closeAccount(w.ana.id, NOW);
    await expect(transferGroupOwnership(w.beto.id, w.group.id, w.ana.id)).rejects.toThrow("Esa persona ya no es miembro del grupo.");
    expect((await prisma.group.findUniqueOrThrow({ where: { id: w.group.id } })).ownerId).toBe(w.beto.id);
    await expect(leaveGroup(w.beto.id, w.group.id, { successorId: w.ana.id, now: NOW })).rejects.toThrow("Esa persona ya no está en el grupo. Elegí a otra.");
    expect((await leaveGroup(w.beto.id, w.group.id, { now: NOW })).newOwner).toEqual({ id: caro.id, name: "Caro" });
  });

  it("si la temporada termina y se cierra antes de la limpieza, queda como foto y el premio es de otro", async () => {
    const w = await world();
    const [before] = await getSeasonStandings(w.season.id);
    expect(before.userId).toBe(w.ana.id);
    await closeAccount(w.ana.id, NOW);
    await finalizeSeason(w.season.id, { publish: true, now: LATER });

    const check = async () => {
      expect((await getSeasonStandings(w.season.id)).map((s) => [s.userId, s.rank])).toEqual([[w.beto.id, 1]]);
      expect((await getInactiveStandings(w.season.id)).map((s) => [s.userId, s.state, s.daysTrained, s.points])).toEqual([[w.ana.id, "left", before.daysTrained, before.points]]);
      expect(await prisma.seasonAwardWinner.findMany({ select: { userId: true } })).toEqual([{ userId: w.beto.id }]);
    };
    await check();
    expect(await finishDeletedAccount(w.ana.id, { now: LATER, backoffMs: 0 })).toBe(true);
    await check();
  });

  it("una que todavía no había empezado no guarda rastro", async () => {
    const w = await world();
    const next = await makeSeason(w.group.id, w.cat.id, [w.ana.id, w.beto.id], { start: "2026-11-30", end: "2026-12-06", bonus: 50 });
    await closeAccount(w.ana.id, NOW);
    await finalizeSeason(next.id, { publish: true, now: LATER });
    expect(await prisma.seasonMember.findMany({ where: { seasonId: next.id }, select: { userId: true } })).toEqual([{ userId: w.beto.id }]);
  });

  it("no entra a temporadas nuevas ni vuelve a competir en una que se reabre", async () => {
    const w = await world();
    await finalizeSeason(w.season.id, { publish: true, now: NOW });
    await closeAccount(w.ana.id, NOW);
    await reopenSeason(w.season.id, { now: NOW }); // todavía en fecha: vuelve a estar en juego
    const fresh = await makeSeason(w.group.id, w.cat.id, [w.beto.id], { end: "2026-11-22" });
    await recomputeSeason(fresh.id, { now: NOW });
    for (const id of [w.season.id, fresh.id]) expect((await getSeasonStandings(id)).map((s) => s.userId)).toEqual([w.beto.id]);
    expect(await prisma.seasonMember.count({ where: { seasonId: fresh.id, userId: w.ana.id } })).toBe(0);
  });
});
