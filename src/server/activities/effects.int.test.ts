import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { emitWeekLastDay } from "@/src/server/notifications/scheduled";
import { createActivity } from "./service";

const TZ = "America/Argentina/Buenos_Aires";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-08T12:30:00Z")); // domingo, 9:30 en Buenos Aires
  await resetDb();
});
afterEach(() => {
  vi.useRealTimers();
});

it("guardar el entrenamiento que faltaba da por leído el recordatorio del último día", async () => {
  const cat = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } });
  const u = await prisma.user.create({ data: { email: "a@t.com", passwordHash: "x", name: "Ana", timezone: TZ, weeklyGoal: 2 } });
  const train = (localDate: string) =>
    createActivity(u.id, { clientRequestId: randomUUID(), activityCategoryId: cat.id, localDate, localTime: "08:00", durationMinutes: 40, exercises: [] });
  const reminder = () => prisma.notification.findFirstOrThrow({ where: { type: "week_last_day" } });
  await train("2026-11-03");
  await emitWeekLastDay();
  expect((await reminder()).readAt).toBeNull();
  await train("2026-11-08");
  expect((await reminder()).readAt).not.toBeNull();
});
