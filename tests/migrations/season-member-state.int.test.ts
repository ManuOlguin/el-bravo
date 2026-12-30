import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_state");
  db.migrateTo("20261228120100_group_owner_invites");
  await insertLegacyGroup(db);
  db.migrateTo("20261228120200_season_member_state");
}, 120_000);
afterAll(() => db?.drop());

describe("migración season_member_state", () => {
  it("quien ya competía queda activo, con su puesto y sus puntos", async () => {
    expect(await db.query("SELECT userId, `rank`, points, state FROM `SeasonStanding`")).toEqual([{ userId: "u1", rank: 1, points: 89, state: "active" }]);
    expect(await db.query("SELECT leftAt, disqualifiedAt, disqualifiedById, disqualifiedReason FROM `SeasonMember`")).toEqual([
      { leftAt: null, disqualifiedAt: null, disqualifiedById: null, disqualifiedReason: null },
    ]);
  });

  it("acepta los otros dos estados y rechaza cualquier otro", async () => {
    await db.query("UPDATE `SeasonStanding` SET state = 'left'");
    await db.query("UPDATE `SeasonStanding` SET state = 'disqualified'");
    await expect(db.query("UPDATE `SeasonStanding` SET state = 'paused'")).rejects.toThrow();
  });
});
