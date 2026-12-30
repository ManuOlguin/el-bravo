import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => ({ user: null as null | { id: string; timezone: string } }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  return {
    requireUser: async () => {
      if (!session.user) throw new AuthError("UNAUTHENTICATED");
      return session.user;
    },
  };
});

import { getStatsExtras } from "@/src/features/stats/data";
import { loadWorkoutMonthAction } from "./actions";

const TZ = "America/Argentina/Buenos_Aires";
const MONTH = "2026-10";

describe("un mes del historial", () => {
  let categoryId: string;
  let owner: string;
  const person = async (name: string, timezone = TZ) => (await prisma.user.create({ data: { email: `${name}@e.com`, passwordHash: "x", name, timezone } })).id;
  const train = async (userId: string, date: string, time: string, tz = TZ) =>
    (await prisma.activity.create({ data: { userId, activityCategoryId: categoryId, startedAt: zonedToUtc(date, time, tz), durationMinutes: 30 } })).id;
  const as = (id: string, timezone = TZ) => (session.user = { id, timezone });
  const month = async (m = MONTH) => {
    const r = await loadWorkoutMonthAction(m);
    if (!r.ok) throw new Error(r.error);
    return r.data.map((i) => i.id);
  };

  beforeEach(async () => {
    await resetDb();
    session.user = null;
    categoryId = (await prisma.activityCategory.create({ data: { slug: "running", name: "Running" } })).id;
    owner = await person("dueno");
  });

  it("trae todos los de ese mes, del más nuevo al más viejo, y nada de los vecinos", async () => {
    const before = await train(owner, "2026-09-30", "23:59");
    const first = await train(owner, "2026-10-01", "00:00");
    const last = await train(owner, "2026-10-31", "23:59");
    const after = await train(owner, "2026-11-01", "00:00");
    const december = await train(owner, "2026-12-31", "23:59");
    as(owner);
    expect(await month()).toEqual([last, first]);
    expect(await month("2026-09")).toEqual([before]);
    expect(await month("2026-11")).toEqual([after]);
    expect(await month("2026-12")).toEqual([december]);
    expect(await month("2026-08")).toEqual([]);
  });

  it("el mes es el de la zona de la persona, el mismo que marca el calendario", async () => {
    // 01:30 UTC del 1.º de noviembre: en Buenos Aires todavía es octubre; en Madrid ya es noviembre.
    const id = (await prisma.activity.create({ data: { userId: owner, activityCategoryId: categoryId, startedAt: new Date("2026-11-01T01:30:00Z"), durationMinutes: 30 } })).id;
    as(owner);
    expect(await month()).toEqual([id]);
    expect((await getStatsExtras(owner, { tz: TZ, start: "2026-12-21" })).trainedDays).toEqual({ "2026-10-31": 1 });
    as(owner, "Europe/Madrid");
    expect(await month()).toEqual([]);
    expect(await month("2026-11")).toEqual([id]);
    expect((await getStatsExtras(owner, { tz: "Europe/Madrid", start: "2026-12-21" })).trainedDays).toEqual({ "2026-11-01": 1 });
  });

  it("si el mes empieza un día que cambia la hora, no se pierde ni se repite ningún entrenamiento", async () => {
    // En Asunción el 1-oct-2017 empezó a la 01:00: las 00:00 no existieron.
    const tz = "America/Asuncion";
    const before = await train(owner, "2017-09-30", "23:30", tz);
    const after = await train(owner, "2017-10-01", "01:15", tz);
    as(owner, tz);
    expect(await month("2017-09")).toEqual([before]);
    expect(await month("2017-10")).toEqual([after]);
  });

  it("solo lo propio: ni un compañero de grupo, ni quien lo sigue, ni otro, ni alguien sin sesión llega a lo ajeno", async () => {
    const mine = await train(owner, "2026-10-26", "18:00");
    const [mate, follower, stranger] = [await person("companero"), await person("seguidor"), await person("otro")];
    await prisma.group.create({ data: { name: "G", members: { create: [owner, mate].map((userId) => ({ userId, role: "member" as const, status: "accepted" as const })) } } });
    await prisma.follow.create({ data: { followerId: follower, followingId: owner } });

    as(owner);
    expect(await month()).toEqual([mine]);
    for (const viewer of [mate, follower, stranger]) {
      as(viewer);
      expect(await month()).toEqual([]);
      // Un argumento de más no elige de quién es.
      const forged = await (loadWorkoutMonthAction as (m: string, u: string) => ReturnType<typeof loadWorkoutMonthAction>)(MONTH, owner);
      expect(forged).toMatchObject({ ok: true, data: [] });
      expect((await getStatsExtras(viewer, { tz: TZ, start: "2026-12-21" })).trainedDays).toEqual({});
    }
    session.user = null;
    expect((await loadWorkoutMonthAction(MONTH)).ok).toBe(false);
  });

  it("un mes que no existe es un error, no una consulta", async () => {
    as(owner);
    for (const bad of ["2026-13", "2026-00", "2026-10-01", "octubre", ""]) expect((await loadWorkoutMonthAction(bad)).ok).toBe(false);
  });
});
