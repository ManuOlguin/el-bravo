import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigrationDb, insertLegacyGroup, type MigrationDb } from "@/tests/setup/migration-db";

let db: MigrationDb;

beforeAll(async () => {
  db = await createMigrationDb("mig_owner");
  db.migrateTo("20261227120000_routine_links");
  await insertLegacyGroup(db);
  db.migrateTo("20261228120100_group_owner_invites");
}, 120_000);
afterAll(() => db?.drop());

describe("migración group_owner_invites", () => {
  it("los grupos que ya existían quedan sin dueño y con la invitación abierta", async () => {
    expect(await db.query("SELECT ownerId, membersCanInvite, createdBy FROM `Group`")).toEqual([{ ownerId: null, membersCanInvite: 1, createdBy: "u1" }]);
  });

  it("si se borra la fila del dueño, el grupo queda y el dueño pasa a nulo", async () => {
    await db.query("UPDATE `Group` SET ownerId = 'u2'");
    await db.query("DELETE FROM `User` WHERE id = 'u2'");
    expect(await db.query("SELECT id, ownerId FROM `Group`")).toEqual([{ id: "g1", ownerId: null }]);
  });
});
