import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";

vi.mock("server-only", () => ({}));

import { emitSeasonDaysLeft, emitWeekLastDay, settleWeekReminder } from "./scheduled";

const TZ = "America/Argentina/Buenos_Aires";
const SUNDAY = new Date("2026-11-08T12:30:00Z"); // domingo, 9:30 en Buenos Aires
const at = (date: string, time = "18:00") => zonedToUtc(date, time, TZ);

let catId: string;
let seq = 0;
const makeUser = (weeklyGoal = 2, timezone = TZ) =>
  prisma.user.create({ data: { email: `u${++seq}@t.com`, passwordHash: "x", name: "U", weeklyGoal, timezone } });
const train = (userId: string, startedAt: Date) =>
  prisma.activity.create({ data: { userId, activityCategoryId: catId, startedAt, durationMinutes: 40 } });
const recipients = async (type: "week_last_day" | "season_days_left") =>
  (await prisma.notification.findMany({ where: { type }, select: { recipientId: true } })).map((n) => n.recipientId).sort();

beforeEach(async () => {
  await resetDb();
  vi.unstubAllEnvs();
  catId = (await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } })).id;
});

describe("emitWeekLastDay", () => {
  it("llega solo a quien cumple entrenando hoy, una sola vez", async () => {
    const [oneLeft, twoLeft, done, inactive] = [await makeUser(2), await makeUser(3), await makeUser(1), await makeUser(1)];
    for (const u of [oneLeft, twoLeft, done]) await train(u.id, at("2026-11-03"));
    await train(inactive.id, at("2026-09-01"));
    expect(await emitWeekLastDay(SUNDAY)).toBe(1);
    expect(await emitWeekLastDay(SUNDAY)).toBe(0); // devuelve las que creó
    expect(await recipients("week_last_day")).toEqual([oneLeft.id]);
  });

  it("no le llega a una cuenta desactivada ni a una borrada", async () => {
    const [off, deleted] = [await makeUser(2), await makeUser(2)];
    for (const u of [off, deleted]) await train(u.id, at("2026-11-03"));
    await prisma.user.update({ where: { id: off.id }, data: { isActive: false } });
    await prisma.user.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    await emitWeekLastDay(SUNDAY);
    expect(await recipients("week_last_day")).toEqual([]);
  });

  it("cuenta desde el primer minuto del lunes, aunque se mire el domingo a última hora", async () => {
    const u = await makeUser(2);
    await train(u.id, at("2026-11-02", "00:05"));
    await emitWeekLastDay(at("2026-11-08", "23:50"));
    expect(await recipients("week_last_day")).toEqual([u.id]);
  });

  it("usa la zona de cada persona: en Auckland ya es lunes y el sábado no le llega a nadie", async () => {
    const nz = await makeUser(2, "Pacific/Auckland");
    const ar = await makeUser(2);
    for (const u of [nz, ar]) await train(u.id, at("2026-11-04"));
    expect(await emitWeekLastDay(new Date("2026-11-07T10:30:00Z"))).toBe(0);
    await emitWeekLastDay(SUNDAY);
    expect(await recipients("week_last_day")).toEqual([ar.id]);
  });

  it("contando días, quien ya entrenó hoy no puede sumar otro", async () => {
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2026-11-02");
    const u = await makeUser(2);
    await train(u.id, at("2026-11-08", "08:00"));
    expect(await emitWeekLastDay(SUNDAY)).toBe(0);
  });

  it("mide con el objetivo de esta semana, no con el que empieza el lunes", async () => {
    const [raises, lowers] = [await makeUser(5), await makeUser(2)]; // `User.weeklyGoal`: lo último elegido
    for (const [u, now, next] of [[raises, 2, 5], [lowers, 5, 2]] as const) {
      await prisma.userWeeklyGoal.createMany({ data: [{ userId: u.id, effectiveFrom: "1970-01-05", goal: now }, { userId: u.id, effectiveFrom: "2026-11-09", goal: next }] });
      await train(u.id, at("2026-11-03"));
    }
    await emitWeekLastDay(SUNDAY);
    expect(await recipients("week_last_day")).toEqual([raises.id]);
  });

  it("no le llega a quien la apagó", async () => {
    const u = await makeUser(2);
    await train(u.id, at("2026-11-03"));
    await prisma.notificationPreference.create({ data: { userId: u.id, type: "week_last_day", inApp: false } });
    expect(await emitWeekLastDay(SUNDAY)).toBe(0);
    expect(await recipients("week_last_day")).toEqual([]);
  });

  it("al cumplir la semana queda leída", async () => {
    const u = await makeUser(2);
    await train(u.id, at("2026-11-03"));
    await emitWeekLastDay(SUNDAY);
    await settleWeekReminder(u.id, SUNDAY);
    expect((await prisma.notification.findFirstOrThrow()).readAt).toBeNull();
    await train(u.id, at("2026-11-08", "09:00"));
    await settleWeekReminder(u.id, SUNDAY);
    expect((await prisma.notification.findFirstOrThrow()).readAt).not.toBeNull();
  });
});

describe("emitSeasonDaysLeft", () => {
  async function season(startDate: string, endDate: string) {
    const [a, left, out] = [await makeUser(), await makeUser(), await makeUser()];
    const g = await prisma.group.create({
      data: { name: "Los Bravos", timezone: TZ, members: { create: [a, left, out].map((u) => ({ userId: u.id, role: "member" as const, leftAt: u === left ? new Date() : null })) } },
    });
    const s = await prisma.season.create({
      data: {
        groupId: g.id, name: "Verano", startDate: localDateToDbDate(startDate), endDate: localDateToDbDate(endDate),
        members: { create: [{ userId: a.id }, { userId: left.id, leftAt: new Date() }, { userId: out.id, disqualifiedAt: new Date() }] },
      },
    });
    return { s, a };
  }

  it("avisa a 7 y 3 días y el último, solo a quien compite", async () => {
    const { s, a } = await season("2026-10-01", "2026-11-15");
    const on = (d: string) => emitSeasonDaysLeft(at(d, "09:30"));
    expect(await on("2026-11-07")).toEqual([]);
    for (const d of ["2026-11-08", "2026-11-12", "2026-11-15"]) expect(await on(d)).toEqual([s.id]);
    await on("2026-11-15");
    expect(await recipients("season_days_left")).toEqual([a.id, a.id, a.id]);
    expect(await on("2026-11-16")).toEqual([]);
  });

  it("quien dejó el grupo no lo recibe, aunque siga en la temporada", async () => {
    const { a } = await season("2026-10-01", "2026-11-15");
    await prisma.groupMember.updateMany({ where: { userId: a.id }, data: { leftAt: new Date() } });
    await emitSeasonDaysLeft(at("2026-11-12", "09:30"));
    expect(await recipients("season_days_left")).toEqual([]);
  });

  it("le llega a quien está en el grupo aunque todavía no tenga fila en la temporada", async () => {
    const { a } = await season("2026-10-01", "2026-11-15");
    await prisma.seasonMember.deleteMany({ where: { userId: a.id } });
    await emitSeasonDaysLeft(at("2026-11-12", "09:30"));
    expect(await recipients("season_days_left")).toEqual([a.id]);
  });

  it("no avisa el día antes de que empiece", async () => {
    await season("2026-11-09", "2026-11-11");
    expect(await emitSeasonDaysLeft(at("2026-11-08", "09:30"))).toEqual([]);
  });

  it("a 7 días avisa desde las temporadas de 14 días, no en las de 13", async () => {
    const { s } = await season("2026-11-02", "2026-11-15"); // 14 días
    await season("2026-11-03", "2026-11-15"); // 13
    expect(await emitSeasonDaysLeft(at("2026-11-08", "09:30"))).toEqual([s.id]);
  });

  it("los días se cuentan en la zona del grupo", async () => {
    const { s } = await season("2026-10-01", "2026-11-15");
    // 23:30 del 11 en Buenos Aires: en UTC ya es el 12, pero para el grupo faltan 4 días.
    expect(await emitSeasonDaysLeft(at("2026-11-11", "23:30"))).toEqual([]);
    expect(await emitSeasonDaysLeft(at("2026-11-12", "00:30"))).toEqual([s.id]);
  });

  it("una temporada de una semana solo avisa a 3 días y el último", async () => {
    const { s } = await season("2026-11-09", "2026-11-16");
    expect(await emitSeasonDaysLeft(at("2026-11-09", "09:30"))).toEqual([]);
    expect(await emitSeasonDaysLeft(at("2026-11-13", "09:30"))).toEqual([s.id]);
  });

  it("cerrada antes de tiempo no avisa", async () => {
    const { s } = await season("2026-10-01", "2026-11-15");
    await prisma.season.update({ where: { id: s.id }, data: { finalizedAt: new Date() } });
    expect(await emitSeasonDaysLeft(at("2026-11-12", "09:30"))).toEqual([]);
  });
});
