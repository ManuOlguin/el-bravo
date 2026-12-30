import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { defaultPrefs, setPreference } from "./preferences";

const OFF = { inApp: false, email: false, push: false };
const makeUser = () => prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });

describe("notificaciones que nacen apagadas (N1)", () => {
  beforeEach(resetDb);

  it("arranque de semana y rachas, con los tres canales apagados; el resto sigue igual", () => {
    expect(defaultPrefs("first_workout_of_week")).toEqual(OFF);
    expect(defaultPrefs("streak_milestone")).toEqual(OFF);
    expect(defaultPrefs("weekly_goal_met")).toEqual({ inApp: true, email: false, push: true });
    expect(defaultPrefs("week_last_day")).toEqual({ inApp: true, email: false, push: true });
    expect(defaultPrefs("season_days_left")).toEqual({ inApp: true, email: false, push: true });
  });

  it("prender 'En la app' por primera vez prende también el teléfono", async () => {
    const u = await makeUser();
    expect(await setPreference(u.id, "streak_milestone", "inApp", true)).toEqual({ inApp: true, email: false, push: true });
  });

  it("la segunda vez respeta lo que elegiste para el teléfono", async () => {
    const u = await makeUser();
    await setPreference(u.id, "streak_milestone", "inApp", true);
    await setPreference(u.id, "streak_milestone", "push", false);
    await setPreference(u.id, "streak_milestone", "inApp", false);
    expect(await setPreference(u.id, "streak_milestone", "inApp", true)).toEqual({ inApp: true, email: false, push: false });
  });

  it("en las que nacen prendidas no toca los otros canales", async () => {
    const u = await makeUser();
    expect(await setPreference(u.id, "new_follower", "push", false)).toEqual({ inApp: true, email: true, push: false });
  });
});
