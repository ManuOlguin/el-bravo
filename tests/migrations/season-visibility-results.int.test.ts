import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_visibility");
  db.migrateTo("20261228120200_season_member_state");
  await insertLegacyGroup(db);
  db.migrateTo("20261228120300_season_visibility_results");
}, 120_000);
afterAll(() => db?.drop());

describe("migración season_visibility_results", () => {
  it("las temporadas que ya existían siguen igual: todos ven todo y los premios no están a la vista", async () => {
    expect(
      await db.query(
        "SELECT pointsVisibility, showAwards, showAwardPoints, showAwardLeaders, resultsReveal, resultsOpenedAt, resultsOpenedById, resultsDelivery, resultsPdfNonce FROM `Season`"
      )
    ).toEqual([
      {
        pointsVisibility: "all",
        showAwards: 0,
        showAwardPoints: 0,
        showAwardLeaders: 0,
        resultsReveal: "auto",
        resultsOpenedAt: null,
        resultsOpenedById: null,
        resultsDelivery: null,
        resultsPdfNonce: null,
      },
    ]);
  });

  it("acepta los modos y las formas de entrega de la spec", async () => {
    await db.query("UPDATE `Season` SET pointsVisibility = 'chase', resultsDelivery = 'app'");
    await db.query("UPDATE `Season` SET pointsVisibility = 'hidden', resultsDelivery = 'in_person'");
    await expect(db.query("UPDATE `Season` SET pointsVisibility = 'sealed'")).rejects.toThrow();
  });
});
