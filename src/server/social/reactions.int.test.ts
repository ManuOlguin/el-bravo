import { describe, it, expect, beforeEach, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { resetDb, prisma } from "@/tests/setup/db";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/notifications", async (orig) => ({
  ...(await orig<typeof import("@/src/server/notifications")>()),
  notify: vi.fn(async () => {}),
}));
// Las insignias tienen su test (`badges/award.int.test.ts`); acá se cuentan las transacciones de la reacción.
vi.mock("@/src/server/badges/award", () => ({ awardBadges: vi.fn() }));

import { toggleReactionAction } from "@/src/server/actions/social";
import { canViewUserActivities, getReactionSummaries, REACTION_EMOJIS, toggleReaction } from "./reactions";
import { REACTION_CATALOG, reactionKey } from "./reaction-catalog";
import { MAX_DISTINCT_REACTIONS, REACTION_CAP_MESSAGE } from "./reaction-types";
import { notify } from "@/src/server/notifications";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";

type U = { id: string; email: string; name: string | null };
async function user(name: string): Promise<U> {
  return prisma.user.create({ data: { email: `${name.toLowerCase()}@t.com`, passwordHash: "x", name } });
}
async function as(u: U) {
  cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
}
async function activityOf(u: U) {
  const cat = (await prisma.activityCategory.findFirst()) ?? (await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } }));
  return prisma.activity.create({ data: { userId: u.id, activityCategoryId: cat.id, startedAt: new Date(), durationMinutes: 30 } });
}
/** Como llega una persona en el resumen. */
const who = (u: U) => ({ id: u.id, name: u.name, photoUrl: null });
const follows = (a: U, b: U) => prisma.follow.create({ data: { followerId: a.id, followingId: b.id } });

describe("reacciones", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
    vi.mocked(notify).mockClear();
  });

  it("las cinco de siempre", () => {
    expect(REACTION_EMOJIS).toEqual(["💪", "🔥", "👏", "😂", "🫡"]);
  });

  it("toggle: crea y quita; varios emojis distintos de la misma persona conviven", async () => {
    const ana = await user("Ana");
    const beto = await user("Beto");
    await follows(beto, ana);
    const act = await activityOf(ana);
    await as(beto);

    const r1 = await toggleReactionAction(act.id, "💪");
    expect(r1.ok && r1.data.summary).toEqual([{ emoji: "💪", count: 1, mine: true, users: [who(beto)] }]);
    const r2 = await toggleReactionAction(act.id, "🐐");
    expect(r2.ok && r2.data.summary.map((s) => s.emoji)).toEqual(["💪", "🐐"]);
    expect((await prisma.reaction.findMany({ orderBy: { createdAt: "asc" } })).map((r) => r.emoji)).toEqual(["muscle", "1f410"]);

    const r3 = await toggleReactionAction(act.id, "💪");
    expect(r3.ok && r3.data.summary).toEqual([{ emoji: "🐐", count: 1, mine: true, users: [who(beto)] }]);
    expect(await prisma.reaction.count()).toBe(1);
  });

  it("solo acepta emojis del catálogo y entrenamientos que existen", async () => {
    const ana = await user("Ana");
    const act = await activityOf(ana);
    await as(ana);
    for (const bad of ["🍆", "👍🏽", "muscle", "1f410", "", "hola"]) {
      expect(await toggleReactionAction(act.id, bad)).toMatchObject({ ok: false, error: "Esa reacción no existe." });
    }
    expect((await toggleReactionAction("nope", "💪")).ok).toBe(false);
    expect(await prisma.reaction.count()).toBe(0);
  });

  it("las 144 claves conviven en la misma persona y entrenamiento: la base las distingue a todas", async () => {
    const ana = await user("Ana");
    const act = await activityOf(ana);
    // Sin `skipDuplicates`: si la collation confundiera dos claves, el índice único lo rechazaría acá.
    const { count } = await prisma.reaction.createMany({ data: REACTION_CATALOG.map((e) => ({ activityId: act.id, userId: ana.id, emoji: reactionKey(e) })) });
    expect(count).toBe(REACTION_CATALOG.length);
    expect(await prisma.reaction.count({ where: { activityId: act.id, emoji: reactionKey("🐐") } })).toBe(1);
  });

  it("notifica al dueño una vez por persona y entrenamiento; no al quitar ni si reacciona el dueño", async () => {
    const ana = await user("Ana");
    const beto = await user("Beto");
    await follows(beto, ana);
    const act = await activityOf(ana);
    await as(beto);
    await toggleReactionAction(act.id, "🐐");
    expect(notify).toHaveBeenCalledTimes(1);
    const first = vi.mocked(notify).mock.calls[0][0];
    expect(first).toMatchObject({ recipientIds: [ana.id], type: "reaction_received", actorId: beto.id, activityId: act.id, data: { emoji: "🐐" } });
    expect(first.dedupeKey(ana.id)).toBe(`reaction:${act.id}:${beto.id}:${ana.id}`);

    // Un segundo emoji de la misma persona lleva la misma clave: `notify` (idempotente por clave) no duplica.
    await toggleReactionAction(act.id, "🔥");
    expect(vi.mocked(notify).mock.calls[1][0].dedupeKey(ana.id)).toBe(first.dedupeKey(ana.id));

    await toggleReactionAction(act.id, "🐐"); // quitar
    expect(notify).toHaveBeenCalledTimes(2);
    await as(ana);
    expect((await toggleReactionAction(act.id, "🔥")).ok).toBe(true); // el dueño puede reaccionar
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("permisos: dueño, seguidor o grupo en común; un desconocido recibe FORBIDDEN", async () => {
    const ana = await user("Ana");
    const caro = await user("Caro");
    const zoe = await user("Zoe");
    const act = await activityOf(ana);
    const g = await prisma.group.create({ data: { name: "G" } });
    await prisma.groupMember.createMany({ data: [{ groupId: g.id, userId: ana.id, role: "admin" }, { groupId: g.id, userId: caro.id, role: "member" }] });

    await as(zoe);
    expect(await toggleReactionAction(act.id, "💪")).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
    await as(caro);
    expect((await toggleReactionAction(act.id, "💪")).ok).toBe(true);
    // si Caro deja el grupo, ya no puede
    await prisma.groupMember.update({ where: { groupId_userId: { groupId: g.id, userId: caro.id } }, data: { leftAt: new Date() } });
    expect((await toggleReactionAction(act.id, "🔥")).ok).toBe(false);
    await as(ana);
    expect((await toggleReactionAction(act.id, "🫡")).ok).toBe(true);
  });

  it("el resumen: la más usada primero y, a igual cantidad, la que llegó antes; con 'mine', personas y foto", async () => {
    const ana = await user("Ana");
    const beto = await user("Beto");
    const caro = await user("Caro");
    const [a1, a2, a3] = [await activityOf(ana), await activityOf(ana), await activityOf(ana)];
    const add = (activityId: string, userId: string, emoji: string, minute: number) =>
      prisma.reaction.create({ data: { activityId, userId, emoji, createdAt: new Date(Date.UTC(2026, 11, 1, 10, minute)) } });
    // claves internas (ver `reactionKey`)
    await add(a1.id, beto.id, "muscle", 0);
    await add(a1.id, beto.id, "fire", 1);
    await add(a1.id, caro.id, "fire", 2);
    await add(a1.id, caro.id, "1f410", 3);
    await add(a1.id, caro.id, "ya-no-esta", 4); // una clave que salió del catálogo se saltea
    await add(a2.id, caro.id, "salute", 5);

    const map = await getReactionSummaries([a1.id, a2.id, a3.id], beto.id);
    expect(map.get(a1.id)).toEqual([
      { emoji: "🔥", count: 2, mine: true, users: [who(beto), who(caro)] },
      { emoji: "💪", count: 1, mine: true, users: [who(beto)] },
      { emoji: "🐐", count: 1, mine: false, users: [who(caro)] },
    ]);
    expect(map.get(a2.id)).toEqual([{ emoji: "🫡", count: 1, mine: false, users: [who(caro)] }]);
    expect(map.get(a3.id)).toEqual([]);
  });

  it("tope: 12 emojis distintos por entrenamiento; sumarse a uno que ya está siempre se puede", async () => {
    const ana = await user("Ana");
    const beto = await user("Beto");
    const caro = await user("Caro");
    await follows(beto, ana);
    await follows(caro, ana);
    const act = await activityOf(ana);
    const twelve = REACTION_CATALOG.slice(0, MAX_DISTINCT_REACTIONS);
    const extra = REACTION_CATALOG[MAX_DISTINCT_REACTIONS];
    await prisma.reaction.createMany({ data: twelve.map((e) => ({ activityId: act.id, userId: beto.id, emoji: reactionKey(e) })) });

    await as(caro);
    expect(await toggleReactionAction(act.id, extra)).toMatchObject({ ok: false, error: REACTION_CAP_MESSAGE });
    expect(await prisma.reaction.count()).toBe(12);
    expect(notify).not.toHaveBeenCalled();

    // Sumarse a una de las doce, sí.
    const join = await toggleReactionAction(act.id, twelve[3]);
    expect(join.ok && join.data.summary).toHaveLength(12);
    expect(join.ok && join.data.summary.find((s) => s.emoji === twelve[3])?.count).toBe(2);

    // Cuando una se va del todo, entra otra.
    await as(beto);
    await toggleReactionAction(act.id, twelve[0]);
    await as(caro);
    expect((await toggleReactionAction(act.id, extra)).ok).toBe(true);
  });

  it("las reacciones de una cuenta cerrada no se ven ni ocupan lugar en el tope", async () => {
    const ana = await user("Ana");
    const beto = await user("Beto");
    const caro = await user("Caro");
    await follows(caro, ana);
    const act = await activityOf(ana);
    await prisma.reaction.createMany({ data: REACTION_CATALOG.slice(0, MAX_DISTINCT_REACTIONS).map((e) => ({ activityId: act.id, userId: beto.id, emoji: reactionKey(e) })) });
    await prisma.user.update({ where: { id: beto.id }, data: { deletedAt: new Date() } });

    await as(caro);
    const extra = REACTION_CATALOG[MAX_DISTINCT_REACTIONS];
    const r = await toggleReactionAction(act.id, extra);
    expect(r.ok && r.data.summary).toEqual([{ emoji: extra, count: 1, mine: true, users: [who(caro)] }]);
  });

  it("tope con pedidos a la vez: con 11 puestas, de varios emojis nuevos entra uno solo", async () => {
    const ana = await user("Ana");
    const others = [await user("Beto"), await user("Caro"), await user("Dani"), await user("Eli")];
    for (const u of others) await follows(u, ana);
    const eleven = REACTION_CATALOG.slice(0, MAX_DISTINCT_REACTIONS - 1);
    // Varias vueltas: una carrera que se escapa no se ve en la primera.
    for (let round = 0; round < 5; round++) {
      const act = await activityOf(ana);
      await prisma.reaction.createMany({ data: eleven.map((e) => ({ activityId: act.id, userId: ana.id, emoji: reactionKey(e) })) });
      const done = await Promise.allSettled(others.map((u, i) => toggleReaction(u.id, act.id, REACTION_CATALOG[MAX_DISTINCT_REACTIONS - 1 + i])));
      expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(1);
      for (const d of done) if (d.status === "rejected") expect(d.reason).toMatchObject({ userMessage: REACTION_CAP_MESSAGE });
      expect((await getReactionSummaries([act.id], ana.id)).get(act.id)).toHaveLength(MAX_DISTINCT_REACTIONS);
    }
  });

  it("tope con pedidos a la vez, con la foto sacada al empezar la transacción (así lee TiDB): entra uno solo", async () => {
    const ana = await user("Ana");
    const others = [await user("Beto"), await user("Caro"), await user("Dani"), await user("Eli")];
    for (const u of others) await follows(u, ana);
    const act = await activityOf(ana);
    await prisma.reaction.createMany({ data: REACTION_CATALOG.slice(0, MAX_DISTINCT_REACTIONS - 1).map((e) => ({ activityId: act.id, userId: ana.id, emoji: reactionKey(e) })) });

    // MySQL saca la foto en la primera lectura común, que acá viene después del bloqueo; TiDB, en el BEGIN.
    // Una lectura común antes de todo, y esperar a que todas la tengan, deja a MySQL como TiDB.
    const real = prisma.$transaction.bind(prisma) as (fn: (tx: Prisma.TransactionClient) => Promise<unknown>, opts?: object) => Promise<unknown>;
    let ready = 0;
    let go = () => {};
    const all = new Promise<void>((resolve) => (go = resolve));
    const spy = vi.spyOn((globalThis as unknown as { prisma: typeof prisma }).prisma, "$transaction").mockImplementation(((fn: (tx: Prisma.TransactionClient) => Promise<unknown>, opts?: object) =>
      real(async (tx) => {
        await tx.reaction.count();
        if (++ready === others.length) go();
        await all;
        return fn(tx);
      }, opts)) as never);
    const done = await Promise.allSettled(others.map((u, i) => toggleReaction(u.id, act.id, REACTION_CATALOG[MAX_DISTINCT_REACTIONS - 1 + i])));
    spy.mockRestore();

    expect(ready).toBe(others.length);
    expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(1);
    for (const d of done) if (d.status === "rejected") expect(d.reason).toMatchObject({ userMessage: REACTION_CAP_MESSAGE });
    expect((await getReactionSummaries([act.id], ana.id)).get(act.id)).toHaveLength(MAX_DISTINCT_REACTIONS);
  });

  it("un choque pasajero con otra escritura se reintenta una vez; si se repite, o es otro error, falla", async () => {
    const ana = await user("Ana");
    const act = await activityOf(ana);
    const clash = new Prisma.PrismaClientKnownRequestError("write conflict", { code: "P2034", clientVersion: "7" });
    const spy = vi.spyOn((globalThis as unknown as { prisma: typeof prisma }).prisma, "$transaction");
    try {
      spy.mockRejectedValueOnce(clash);
      expect(await toggleReaction(ana.id, act.id, "🐐")).toMatchObject([{ emoji: "🐐", count: 1, mine: true }]);
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRejectedValueOnce(clash).mockRejectedValueOnce(clash);
      await expect(toggleReaction(ana.id, act.id, "🐐")).rejects.toBe(clash);
      spy.mockRejectedValueOnce(new Error("otro"));
      await expect(toggleReaction(ana.id, act.id, "🐐")).rejects.toThrow("otro");
      expect(spy).toHaveBeenCalledTimes(5);
    } finally {
      spy.mockRestore();
    }
    expect(await prisma.reaction.count()).toBe(1);
  });

  it("el mismo emoji nuevo de varias personas a la vez: es uno solo y entran todas", async () => {
    const ana = await user("Ana");
    const others = [await user("Beto"), await user("Caro"), await user("Dani")];
    for (const u of others) await follows(u, ana);
    const act = await activityOf(ana);
    await prisma.reaction.createMany({ data: REACTION_CATALOG.slice(0, MAX_DISTINCT_REACTIONS - 1).map((e) => ({ activityId: act.id, userId: ana.id, emoji: reactionKey(e) })) });
    const last = REACTION_CATALOG[MAX_DISTINCT_REACTIONS - 1];
    await Promise.all(others.map((u) => toggleReaction(u.id, act.id, last)));
    const summary = (await getReactionSummaries([act.id], ana.id)).get(act.id)!;
    expect(summary).toHaveLength(MAX_DISTINCT_REACTIONS);
    expect(summary[0]).toMatchObject({ emoji: last, count: 3 });
  });

  it("quién puede ver y reaccionar: quien es dueño, del grupo o sigue; nadie más, y de una cuenta cerrada nadie", async () => {
    const [ana, member, follower, stranger] = [await user("Ana"), await user("Beto"), await user("Caro"), await user("Zoe")];
    const act = await activityOf(ana);
    const g = await prisma.group.create({ data: { name: "G" } });
    await prisma.groupMember.createMany({ data: [ana, member].map((u) => ({ groupId: g.id, userId: u.id, role: "member" as const })) });
    await follows(follower, ana);
    await follows(ana, stranger); // que Ana siga a alguien no le abre lo suyo
    const can = async () => Promise.all([ana, member, follower, stranger].map((u) => canViewUserActivities(u.id, ana.id)));
    const reacts = async () => {
      const out: boolean[] = [];
      for (const u of [ana, member, follower, stranger]) out.push(await toggleReaction(u.id, act.id, "🐐").then(() => true, () => false));
      return out;
    };
    expect([await can(), await reacts()]).toEqual([[true, true, true, false], [true, true, true, false]]);
    await prisma.user.update({ where: { id: ana.id }, data: { deletedAt: new Date() } });
    expect([await can(), await reacts()]).toEqual([[false, false, false, false], [false, false, false, false]]);
  });
});
