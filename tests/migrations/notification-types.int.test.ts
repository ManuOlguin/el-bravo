import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

const NEW_TYPES = [
  "season_rules_changed",
  "season_closed_early",
  "group_owner_changed",
  "season_results_pending",
  "week_last_day",
  "season_days_left",
  "rival_close",
];
let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_notif");
  db.migrateTo("20261228120300_season_visibility_results");
  await insertLegacyGroup(db);
  await db.query("INSERT INTO `Notification` (id, recipientId, type, dedupeKey) VALUES ('n1', 'u1', 'exercise_promoted', 'k1'), ('n2', 'u1', 'first_workout_of_week', 'k2')");
  await db.query("INSERT INTO `NotificationPreference` (userId, type, inApp) VALUES ('u1', 'rank_overtaken', false)");
  db.migrateTo("20261228120400_notification_types");
}, 120_000);
afterAll(() => db?.drop());

describe("migración notification_types", () => {
  it("las filas que ya existían conservan su tipo", async () => {
    expect(await db.query("SELECT id, type FROM `Notification` ORDER BY id")).toEqual([
      { id: "n1", type: "exercise_promoted" },
      { id: "n2", type: "first_workout_of_week" },
    ]);
    expect(await db.query("SELECT type, inApp FROM `NotificationPreference`")).toEqual([{ type: "rank_overtaken", inApp: 0 }]);
  });

  it("las dos tablas aceptan los siete tipos nuevos, al final del enum", async () => {
    for (const type of NEW_TYPES) {
      await db.query("INSERT INTO `Notification` (id, recipientId, type, dedupeKey) VALUES (?, 'u1', ?, ?)", [`x-${type}`, type, `x-${type}`]);
      await db.query("INSERT INTO `NotificationPreference` (userId, type) VALUES ('u1', ?)", [type]);
    }
    const columns = await db.query<{ t: string }>(
      "SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('Notification', 'NotificationPreference') AND COLUMN_NAME = 'type'"
    );
    expect(columns).toHaveLength(2);
    for (const c of columns) expect(c.t.endsWith(`'exercise_promoted',${NEW_TYPES.map((t) => `'${t}'`).join(",")})`)).toBe(true);
  });

  it("la clave de las preferencias sigue siendo persona y tipo", async () => {
    await expect(db.query("INSERT INTO `NotificationPreference` (userId, type) VALUES ('u1', 'rank_overtaken')")).rejects.toThrow(/Duplicate/);
  });
});
