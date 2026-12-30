import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_reports");
  db.migrateTo("20261228120600_user_weekly_goal");
  await insertLegacyGroup(db);
  db.migrateTo("20261228120700_user_deleted_problem_reports");
}, 120_000);
afterAll(() => db?.drop());

describe("migración user_deleted_problem_reports", () => {
  it("nadie queda como cuenta eliminada ni con origen de zona horaria", async () => {
    expect(await db.query("SELECT id, deletedAt, timezoneSource FROM `User` ORDER BY id")).toEqual([{ id: "u1", deletedAt: null, timezoneSource: null }, { id: "u2", deletedAt: null, timezoneSource: null }]);
  });

  it("un reporte sobrevive a quien lo escribió", async () => {
    await db.query("INSERT INTO `ProblemReport` (id, userId, text, route, appVersion, userAgent) VALUES ('p1', 'u2', 'No carga', '/home', '1', 'test')");
    await db.query("DELETE FROM `User` WHERE id = 'u2'");
    expect(await db.query("SELECT id, userId, text, mediaKey, readAt FROM `ProblemReport`")).toEqual([{ id: "p1", userId: null, text: "No carga", mediaKey: null, readAt: null }]);
  });
});

describe("las siete juntas", () => {
  it("la base de tests, con todas aplicadas, queda igual a schema.prisma", () => {
    const diff = execSync("npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script", {
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST },
      stdio: ["ignore", "pipe", "pipe"],
    }).toString();
    expect(diff.trim()).toBe("-- This is an empty migration.");
  });
});
