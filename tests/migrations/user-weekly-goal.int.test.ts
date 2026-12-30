import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_goal");
  db.migrateTo("20261228120500_activity_custom_category");
  await insertLegacyGroup(db);
  db.migrateTo("20261228120600_user_weekly_goal");
}, 120_000);
afterAll(() => db?.drop());

describe("migración user_weekly_goal", () => {
  it("nace vacía y no toca el objetivo de nadie", async () => {
    expect(await db.query("SELECT * FROM `UserWeeklyGoal`")).toEqual([]);
    expect(await db.query("SELECT id, weeklyGoal FROM `User` ORDER BY id")).toEqual([{ id: "u1", weeklyGoal: 3 }, { id: "u2", weeklyGoal: 3 }]);
  });

  it("una fila por persona y lunes; se va con la persona", async () => {
    await db.query("INSERT INTO `UserWeeklyGoal` (userId, effectiveFrom, goal) VALUES ('u1', '1970-01-05', 3), ('u1', '2026-12-28', 4)");
    await expect(db.query("INSERT INTO `UserWeeklyGoal` (userId, effectiveFrom, goal) VALUES ('u1', '2026-12-28', 5)")).rejects.toThrow(/Duplicate/);
    await db.query("DELETE FROM `User` WHERE id = 'u1'");
    expect(await db.query("SELECT * FROM `UserWeeklyGoal`")).toEqual([]);
  });
});
