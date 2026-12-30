import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_custom");
  db.migrateTo("20261228120400_notification_types");
  await insertLegacyGroup(db);
  await db.query("INSERT INTO `ActivityCategory` (id, slug, name, sortOrder, updatedAt) VALUES ('c1', 'running', 'Running', 2, NOW(3))");
  await db.query("INSERT INTO `SeasonCategory` (id, seasonId, activityCategoryId, weight) VALUES ('sc1', 's1', 'c1', 1.5)");
  await db.query("INSERT INTO `Activity` (id, userId, activityCategoryId, startedAt, durationMinutes) VALUES ('a1', 'u1', 'c1', '2026-12-10 21:00:00', 45)");
  db.migrateTo("20261228120500_activity_custom_category");
}, 120_000);
afterAll(() => db?.drop());

describe("migración activity_custom_category", () => {
  it("suma Fútbol y Otra al final del catálogo, apagadas", async () => {
    expect(await db.query("SELECT slug, name, sortOrder, isActive, usesExercises FROM `ActivityCategory` ORDER BY sortOrder")).toEqual([
      { slug: "running", name: "Running", sortOrder: 2, isActive: 1, usesExercises: 0 },
      { slug: "football", name: "Fútbol", sortOrder: 20, isActive: 0, usesExercises: 0 },
      { slug: "other", name: "Otra", sortOrder: 21, isActive: 0, usesExercises: 0 },
    ]);
  });

  it("no toca ninguna temporada", async () => {
    expect(await db.query("SELECT id, weight FROM `SeasonCategory`")).toEqual([{ id: "sc1", weight: "1.50" }]);
  });

  it("los entrenamientos que ya existían quedan sin nombre propio", async () => {
    expect(await db.query("SELECT id, customCategoryName FROM `Activity`")).toEqual([{ id: "a1", customCategoryName: null }]);
  });
});
