import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_public_note");
  db.migrateTo("20261228120700_user_deleted_problem_reports");
  await insertLegacyGroup(db);
  await db.query("INSERT INTO `ActivityCategory` (id, slug, name, sortOrder, updatedAt) VALUES ('c1', 'running', 'Running', 2, NOW(3))");
  await db.query("INSERT INTO `Activity` (id, userId, activityCategoryId, startedAt, durationMinutes, notes) VALUES ('a1', 'u1', 'c1', '2026-12-10 21:00:00', 45, 'solo mía')");
  db.migrateTo("20261229120000_activity_public_note");
}, 120_000);
afterAll(() => db?.drop());

describe("migración activity_public_note", () => {
  it("los entrenamientos que ya existían quedan sin nota para los amigos y con su nota privada como estaba", async () => {
    expect(await db.query("SELECT id, notes, publicNote FROM `Activity`")).toEqual([{ id: "a1", notes: "solo mía", publicNote: null }]);
  });
  it("la columna acepta 280 caracteres y es opcional", async () => {
    await db.query("UPDATE `Activity` SET publicNote = ? WHERE id = 'a1'", ["a".repeat(280)]);
    expect(await db.query("SELECT publicNote FROM `Activity`")).toEqual([{ publicNote: "a".repeat(280) }]);
  });
});

