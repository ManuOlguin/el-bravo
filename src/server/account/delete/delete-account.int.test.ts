import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

const seasons = vi.hoisted(() => ({ skipStray: false }));
vi.mock("./seasons", async (orig) => {
  const real = await orig<typeof import("./seasons")>();
  return { ...real, leaveStraySeasons: async (...args: Parameters<typeof real.leaveStraySeasons>) => (seasons.skipStray ? undefined : real.leaveStraySeasons(...args)) };
});

import { finalizeSeason, recomputeSeason } from "@/src/server/scoring";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { addMember } from "@/src/server/groups/membership";
import { closeAccount, finishDeletedAccount, resumeDeletedAccounts } from "./index";
import { addPhoto, BASE, makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train } from "./testing/fixtures";
import { deletedKeys, failing, hooks, resetStorageMock, stored } from "./testing/storage-mock";

const OPTS = { now: NOW, backoffMs: 0 };
/** Un nombre que no aparece en ningún otro dato de prueba. */
const NAME = "Zulma-Quirquincho";

/** Lo mismo que hace la acción: cerrar, y después terminar. */
const deleteAccount = async (id: string) => finishDeletedAccount(id, { ...OPTS, ...(await closeAccount(id, NOW)) });

beforeEach(async () => {
  await resetDb();
  resetStorageMock();
  seasons.skipStray = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** Ana con de todo: tres temporadas (cerrada, terminada sin cerrar y en curso), un grupo sola, contenido y vínculos. */
async function anaWithEverything() {
  const [ana, beto] = [await makeUser(NAME), await makeUser("Beto")];
  await prisma.user.update({ where: { id: ana.id }, data: { bio: "bio de ana", photoUrl: `${BASE}/avatars/${ana.id}/cara.webp` } });
  const cat = await makeCategory();
  const group = await makeGroup("Los Bravos", [beto.id, ana.id]);
  const solo = await makeGroup("Solo Ana", [ana.id]);
  await prisma.group.update({ where: { id: solo.id }, data: { photoUrl: `${BASE}/groups/${solo.id}/foto.webp` } });
  const both = [ana.id, beto.id];

  const workouts = await train(ana.id, cat.id, MONDAY, 5);
  const [his] = await train(beto.id, cat.id, MONDAY, 2);
  const photo = await addPhoto(workouts[0].id);
  const closed = await makeSeason(group.id, cat.id, both, { end: "2026-11-04", bonus: 30 });
  await finalizeSeason(closed.id, { publish: true, now: NOW });
  const ended = await makeSeason(group.id, cat.id, both, { start: "2026-11-05", end: "2026-11-08" });
  const open = await makeSeason(group.id, cat.id, both, { end: "2026-11-29" });
  await recomputeSeason(ended.id, { now: NOW });
  await recomputeSeason(open.id, { now: NOW });

  const mine = await prisma.exercise.create({ data: { slug: "propio", name: "Propio", createdByUserId: ana.id } });
  const shared = await prisma.exercise.create({ data: { slug: "compartido", name: "Compartido", createdByUserId: ana.id } });
  await prisma.activityExercise.create({ data: { activityId: workouts[0].id, exerciseId: mine.id, position: 0, sets: { create: [{ position: 0, reps: 8 }] } } });
  const routine = await prisma.routine.create({ data: { userId: ana.id, name: "Piernas", exercises: { create: [{ exerciseId: mine.id, position: 0 }] } } });
  const copy = await prisma.routine.create({
    data: { userId: beto.id, name: "Copia", copiedFromRoutineId: routine.id, copiedFromUserName: NAME, exercises: { create: [{ exerciseId: shared.id, position: 0 }] } },
  });
  const badge = await prisma.badge.create({ data: { code: "B", name: "B", description: "", metric: "m" } });
  await prisma.userBadge.create({ data: { userId: ana.id, badgeId: badge.id, level: 1 } });
  await prisma.reaction.createMany({ data: [{ userId: ana.id, activityId: his.id, emoji: "fire" }, { userId: beto.id, activityId: workouts[0].id, emoji: "fire" }] });
  await prisma.follow.createMany({ data: [{ followerId: ana.id, followingId: beto.id }, { followerId: beto.id, followingId: ana.id }] });
  await prisma.notification.createMany({
    data: [
      { recipientId: ana.id, actorId: beto.id, type: "new_follower", dedupeKey: "1" },
      { recipientId: beto.id, actorId: ana.id, type: "new_follower", dedupeKey: "2" },
      { recipientId: beto.id, actorId: beto.id, type: "group_owner_changed", data: { newOwnerId: ana.id, newOwnerName: NAME }, dedupeKey: "3" },
    ],
  });
  await prisma.device.create({ data: { userId: ana.id, platform: "web" } });
  await prisma.notificationPreference.create({ data: { userId: ana.id, type: "new_follower" } });
  await prisma.passwordResetToken.create({ data: { userId: ana.id, tokenHash: "t", expiresAt: NOW } });
  await prisma.userWeeklyGoal.create({ data: { userId: ana.id, effectiveFrom: MONDAY, goal: 4 } });
  await prisma.problemReport.create({ data: { userId: ana.id, text: "No anda", route: "/home", appVersion: "1", userAgent: "x" } });
  // Nunca quedaron en una fila: una captura que no se mandó y una foto de perfil vieja. La última es de otra persona.
  for (const key of [`reports/${ana.id}/suelta.webp`, `avatars/${ana.id}/vieja.webp`, `avatars/${ana.id}0/otra.webp`]) stored.add(key);
  return { ana, beto, cat, group, solo, closed, ended, open, workouts, his, photo, mine, shared, copy };
}

const rowOf = async (seasonId: string, userId: string) => {
  const s = (await getSeasonStandings(seasonId)).find((r) => r.userId === userId)!;
  return { rank: s.rank, points: s.points, daysTrained: s.daysTrained };
};

/** Columnas de texto o JSON de toda la base donde aparece `needle`. */
async function columnsWith(needle: string): Promise<string[]> {
  const columns = await prisma.$queryRaw<{ t: string; c: string }[]>`
    SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND DATA_TYPE IN ('char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext', 'json')`;
  const found: string[] = [];
  for (const { t, c } of columns) {
    const [row] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT COUNT(*) AS n FROM \`${t}\` WHERE LOWER(CAST(\`${c}\` AS CHAR)) LIKE ?`, `%${needle.toLowerCase()}%`);
    if (Number(row.n)) found.push(`${t.toLowerCase()}.${c}`); // MySQL en Mac guarda las tablas en minúsculas
  }
  return found.sort();
}

describe("deleteAccount, de punta a punta", () => {
  it("borra una cuenta con de todo y deja solo los resultados", async () => {
    const w = await anaWithEverything();
    const { ana, beto } = w;
    const closedBefore = await rowOf(w.closed.id, ana.id);
    const endedBefore = await rowOf(w.ended.id, ana.id);
    const openBefore = await rowOf(w.open.id, ana.id);

    expect(await columnsWith(NAME)).toEqual(["notification.data", "routine.copiedFromUserName", "user.email", "user.name"]);

    expect(await deleteAccount(ana.id)).toBe(true);

    // Ni su nombre, ni su correo, ni sus notas en ninguna columna de la base
    for (const needle of [NAME, ana.email, "bio de ana"]) expect(await columnsWith(needle)).toEqual([]);
    expect(await prisma.activity.count({ where: { notes: "privado" } })).toBe(2); // las de Beto

    // Quién era
    const row = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    expect(row).toMatchObject({ name: null, bio: null, photoUrl: null, passwordHash: "", isActive: false, deletedAt: NOW });
    expect(row.email).toBe(`deleted+${ana.id}@elbravo.invalid`);

    // Archivos
    expect([...deletedKeys].sort()).toEqual(
      [
        `activities/${w.workouts[0].id}/f-thumb.webp`,
        `activities/${w.workouts[0].id}/f.webp`,
        `avatars/${ana.id}/cara-thumb.webp`,
        `avatars/${ana.id}/cara.webp`,
        `avatars/${ana.id}/vieja.webp`,
        `reports/${ana.id}/suelta.webp`,
        `groups/${w.solo.id}/foto-thumb.webp`,
        `groups/${w.solo.id}/foto.webp`,
      ].sort()
    );

    // Tabla por tabla: lo que se va
    const byUser = { where: { userId: ana.id } };
    expect({
      activities: await prisma.activity.count(byUser),
      media: await prisma.activityMedia.count(),
      sets: await prisma.activitySet.count(),
      routines: await prisma.routine.count(byUser),
      reactions: await prisma.reaction.count(byUser),
      reactionsReceived: await prisma.reaction.count({ where: { activityId: w.workouts[0].id } }),
      badges: await prisma.userBadge.count(byUser),
      devices: await prisma.device.count(byUser),
      preferences: await prisma.notificationPreference.count(byUser),
      resets: await prisma.passwordResetToken.count(byUser),
      goals: await prisma.userWeeklyGoal.count(byUser),
      follows: await prisma.follow.count(),
      notifications: await prisma.notification.count({ where: { OR: [{ recipientId: ana.id }, { actorId: ana.id }] } }),
      soloGroup: await prisma.group.count({ where: { id: w.solo.id } }),
      ownedGroups: await prisma.group.count({ where: { ownerId: ana.id } }),
      reports: await prisma.problemReport.count(byUser),
    }).toEqual({
      activities: 0, media: 0, sets: 0, routines: 0, reactions: 0, reactionsReceived: 0, badges: 0, devices: 0,
      preferences: 0, resets: 0, goals: 0, follows: 0, notifications: 0, soloGroup: 0, ownedGroups: 0, reports: 0,
    });
    expect(await prisma.exercise.findMany({ select: { id: true, createdByUserId: true } })).toEqual([{ id: w.shared.id, createdByUserId: ana.id }]);
    expect(await prisma.routine.findUniqueOrThrow({ where: { id: w.copy.id } })).toMatchObject({ copiedFromRoutineId: null, copiedFromUserName: null });
    expect(await prisma.problemReport.findFirstOrThrow()).toMatchObject({ userId: null, text: "No anda" });
    expect((await prisma.groupMember.findFirstOrThrow({ where: { groupId: w.group.id, userId: ana.id } })).leftAt).not.toBeNull();

    // Lo que queda: resultados de las terminadas, con su puesto, sus puntos y su premio
    expect(await rowOf(w.closed.id, ana.id)).toEqual(closedBefore);
    expect((await prisma.season.findUniqueOrThrow({ where: { id: w.ended.id } })).finalizedAt).toEqual(NOW);
    expect(await rowOf(w.ended.id, ana.id)).toEqual(endedBefore);
    expect(await prisma.seasonAwardWinner.count({ where: { userId: ana.id, seasonAward: { seasonId: w.closed.id } } })).toBe(1);
    expect(await prisma.scoreEntry.count({ where: { seasonId: w.closed.id, userId: ana.id, kind: "workout", activityId: null } })).toBe(3);

    // En la que sigue: foto, fuera de la tabla de quienes compiten, y no se mueve con un recálculo
    await recomputeSeason(w.open.id, { now: NOW });
    expect((await getSeasonStandings(w.open.id)).map((s) => s.userId)).toEqual([beto.id]);
    expect((await getInactiveStandings(w.open.id)).map((s) => [s.userId, s.points, s.daysTrained])).toEqual([[ana.id, openBefore.points, openBefore.daysTrained]]);

    // Lo de los demás no se toca
    expect(await prisma.activity.count({ where: { userId: beto.id } })).toBe(2);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: beto.id } })).name).toBe("Beto");
  });
});

describe("los demás", () => {
  it("conservan sus puntos, línea por línea: cerrada, sin cerrar y en curso", async () => {
    const w = await anaWithEverything();
    const caro = await makeUser("Caro");
    await prisma.groupMember.create({ data: { groupId: w.group.id, userId: caro.id, role: "member" } });
    await train(caro.id, w.cat.id, MONDAY, 6);
    await recomputeSeason(w.open.id, { now: NOW });
    const ids = [w.closed.id, w.ended.id, w.open.id];
    /** La tabla entera de los demás. El puesto va aparte: en la que sigue en juego, quien se va deja su lugar. */
    const table = () =>
      prisma.seasonStanding.findMany({ where: { seasonId: { in: ids }, userId: { not: w.ana.id } }, orderBy: [{ seasonId: "asc" }, { userId: "asc" }], omit: { id: true, rank: true } });
    const lines = () =>
      prisma.scoreEntry.findMany({
        where: { seasonId: { in: ids }, userId: { not: w.ana.id } },
        orderBy: [{ seasonId: "asc" }, { userId: "asc" }, { kind: "asc" }, { weekKey: "asc" }, { activityId: "asc" }],
        omit: { id: true },
      });
    const closed = () => prisma.seasonStanding.findMany({ where: { seasonId: w.closed.id }, orderBy: { userId: "asc" } });
    const winners = () => prisma.seasonAwardWinner.findMany({ where: { seasonAward: { seasonId: w.closed.id } }, orderBy: { id: "asc" } });
    const before = { table: await table(), lines: await lines(), closed: await closed(), winners: await winners() };
    expect(before.table).toHaveLength(4); // Beto en las tres y Caro en la que sigue
    expect(before.winners.map((x) => x.userId)).toEqual([w.ana.id]);

    expect(await deleteAccount(w.ana.id)).toBe(true);
    await recomputeSeason(w.open.id, { now: NOW });

    expect({ table: await table(), lines: await lines(), closed: await closed(), winners: await winners() }).toEqual(before);
  });

  it("la cuenta borrada no entra a la temporada siguiente ni gana El Fantasma", async () => {
    const w = await anaWithEverything();
    await deleteAccount(w.ana.id);
    const next = await makeSeason(w.group.id, w.cat.id, [], { end: "2026-11-15" });
    for (const id of [w.open.id, next.id]) {
      await prisma.seasonAward.create({ data: { seasonId: id, awardType: "ghost" } });
      await recomputeSeason(id, { now: NOW });
      await finalizeSeason(id, { publish: true, now: new Date("2026-12-10T15:00:00Z") });
    }
    expect(await prisma.seasonMember.count({ where: { seasonId: next.id, userId: w.ana.id } })).toBe(0);
    expect((await getSeasonStandings(next.id)).map((s) => s.userId)).toEqual([w.beto.id]);
    expect(await prisma.seasonAwardWinner.count({ where: { userId: w.ana.id, seasonAward: { seasonId: { in: [w.open.id, next.id] } } } })).toBe(0);
  });
});

describe("lo que la limpieza vuelve a mirar", () => {
  it("borra lo que llegó entre el cierre y la limpieza", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const closed = await closeAccount(ana.id, NOW);
    await prisma.follow.create({ data: { followerId: beto.id, followingId: ana.id } });
    await prisma.notification.create({ data: { recipientId: ana.id, actorId: beto.id, type: "new_follower", dedupeKey: "1" } });
    await prisma.device.create({ data: { userId: ana.id, platform: "web" } });
    expect(await finishDeletedAccount(ana.id, { ...OPTS, ...closed })).toBe(true);
    expect([await prisma.follow.count(), await prisma.notification.count(), await prisma.device.count()]).toEqual([0, 0, 0]);
  });

  it("borra también lo que haya suelto en la carpeta del grupo donde estaba sola", async () => {
    const ana = await makeUser("Ana");
    const [solo, other] = [await makeGroup("Solo Ana", [ana.id]), await makeGroup("De otro", [(await makeUser("Beto")).id])];
    const kept = `groups/${other.id}/foto.webp`;
    for (const key of [`groups/${solo.id}/vieja.webp`, kept]) stored.add(key);
    expect(await deleteAccount(ana.id)).toBe(true);
    expect([...stored]).toEqual([kept]);
  });

  /** Ana compite en la temporada de un grupo del que ya se fue: `leaveGroup` no llega a ella. */
  async function stray() {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const cat = await makeCategory();
    const group = await makeGroup("G", [beto.id, ana.id]);
    await train(ana.id, cat.id, MONDAY, 3);
    const open = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-29" });
    await prisma.groupMember.updateMany({ where: { userId: ana.id }, data: { leftAt: NOW } });
    return { ana, open };
  }

  it("deja como foto la inscripción de un grupo del que ya se había ido", async () => {
    const { ana, open } = await stray();
    expect(await deleteAccount(ana.id)).toBe(true);
    expect((await getInactiveStandings(open.id)).map((s) => [s.userId, s.state, s.daysTrained])).toEqual([[ana.id, "left", 3]]);
  });

  it("si sigue compitiendo en algún lado, no borra los entrenamientos", async () => {
    const { ana } = await stray();
    seasons.skipStray = true;
    expect(await deleteAccount(ana.id)).toBe(false);
    expect(await prisma.activity.count({ where: { userId: ana.id } })).toBe(3);
  });
});

describe("cuando algo no se puede", () => {
  it("si se corta apenas cerrada, el repaso termina y los resultados quedan igual", async () => {
    const w = await anaWithEverything();
    const ended = await rowOf(w.ended.id, w.ana.id);
    await closeAccount(w.ana.id, NOW);
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(5);
    expect(await resumeDeletedAccounts(OPTS)).toEqual({ checked: 1, pending: 0 });
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(0);
    expect(await prisma.group.count({ where: { id: w.solo.id } })).toBe(0);
    expect(await rowOf(w.ended.id, w.ana.id)).toEqual(ended);
  });

  it("si falla una foto, la cuenta se cierra igual y el repaso la termina", async () => {
    const w = await anaWithEverything();
    failing.add(w.photo.storageKey!);
    expect(await deleteAccount(w.ana.id)).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: w.ana.id } })).deletedAt).toEqual(NOW);
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(1);

    expect(await resumeDeletedAccounts(OPTS)).toEqual({ checked: 1, pending: 1 });
    failing.clear();
    expect(await resumeDeletedAccounts(OPTS)).toEqual({ checked: 1, pending: 0 });
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(0);
    expect(await prisma.exercise.count({ where: { id: w.mine.id } })).toBe(0);
  });

  it("un grupo donde no hay nadie más no se borra hasta que se borre su foto", async () => {
    const w = await anaWithEverything();
    failing.add(`groups/${w.solo.id}/foto.webp`);
    expect(await deleteAccount(w.ana.id)).toBe(false);
    expect(await prisma.group.count({ where: { id: w.solo.id } })).toBe(1);
    expect(await prisma.activity.count({ where: { userId: w.ana.id } })).toBe(0); // lo demás siguió
    failing.clear();
    await resumeDeletedAccounts(OPTS);
    expect(await prisma.group.count({ where: { id: w.solo.id } })).toBe(0);
  });

  it("si alguien entra al grupo mientras se borra, no queda un grupo vivo sin su foto", async () => {
    const [ana, caro] = [await makeUser("Ana"), await makeUser("Caro")];
    const solo = await makeGroup("Solo Ana", [ana.id]);
    const key = `groups/${solo.id}/foto.webp`;
    stored.add(key);
    await prisma.group.update({ where: { id: solo.id }, data: { photoUrl: `${BASE}/${key}` } });
    let join: Promise<string> | undefined;
    hooks.beforeDelete = async () => {
      join ??= addMember(solo.id, caro.id, { allowRemoved: false }).then(() => "entró", () => "no entró");
      await Promise.race([join, new Promise((r) => setTimeout(r, 400))]); // le da tiempo a entrar, si puede
    };
    expect(await deleteAccount(ana.id)).toBe(true);
    expect(await join).toBe("no entró");
    expect(await prisma.group.count({ where: { id: solo.id } })).toBe(0);
    expect(stored.has(key)).toBe(false);
  });

  it("si alguien entró antes, el grupo sigue con su foto", async () => {
    const [ana, caro] = [await makeUser("Ana"), await makeUser("Caro")];
    const solo = await makeGroup("Solo Ana", [ana.id]);
    const key = `groups/${solo.id}/foto.webp`;
    stored.add(key);
    await closeAccount(ana.id, NOW);
    await addMember(solo.id, caro.id, { allowRemoved: false });
    expect(await finishDeletedAccount(ana.id, OPTS)).toBe(true);
    expect((await prisma.group.findUniqueOrThrow({ where: { id: solo.id } })).ownerId).toBe(caro.id);
    expect(stored.has(key)).toBe(true);
  });

  it("lo que termina de subir después de cerrar la cuenta también se borra, durante un mes", async () => {
    const ana = await makeUser("Ana");
    await deleteAccount(ana.id);
    stored.add(`avatars/${ana.id}/tarde.webp`);
    expect(await resumeDeletedAccounts(OPTS)).toEqual({ checked: 1, pending: 0 });
    expect(stored.size).toBe(0);
    expect(await resumeDeletedAccounts({ ...OPTS, now: new Date("2026-12-20T00:00:00Z") })).toEqual({ checked: 0, pending: 0 });
  });

  it("veinte cuentas trabadas no tapan a la siguiente", async () => {
    for (let i = 0; i < 21; i++) await closeAccount((await makeUser(`U${i}`)).id, new Date(NOW.getTime() - i * 60_000));
    const last = await prisma.user.findFirstOrThrow({ orderBy: { updatedAt: "desc" } });
    const at = (min: number) => ({ ...OPTS, now: new Date(NOW.getTime() + min * 60_000) });
    expect((await resumeDeletedAccounts(at(1))).checked).toBe(20);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: last.id } })).updatedAt).toEqual(NOW);
    await resumeDeletedAccounts(at(2));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: last.id } })).updatedAt).toEqual(at(2).now);
  });

  it("el repaso no toca cuentas vivas ni desactivadas", async () => {
    const ana = await makeUser("Ana");
    await prisma.user.update({ where: { id: ana.id }, data: { isActive: false } });
    await train(ana.id, (await makeCategory()).id, MONDAY, 1);
    expect(await resumeDeletedAccounts(OPTS)).toEqual({ checked: 0, pending: 0 });
    expect(await prisma.activity.count()).toBe(1);
  });
});
