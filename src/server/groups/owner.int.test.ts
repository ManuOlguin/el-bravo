import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { getGroupOwnerId } from "./owner";

describe("getGroupOwnerId", () => {
  beforeEach(resetDb);

  it("devuelve el dueño, no a quien creó el grupo", async () => {
    const creator = await prisma.user.create({ data: { email: "c@x.com", passwordHash: "x" } });
    const owner = await prisma.user.create({ data: { email: "o@x.com", passwordHash: "x" } });
    const g = await prisma.group.create({ data: { name: "G", createdBy: creator.id, ownerId: owner.id } });
    expect(await getGroupOwnerId(g.id)).toBe(owner.id);
  });

  it("null si no tiene dueño o el grupo no existe", async () => {
    const g = await prisma.group.create({ data: { name: "G" } });
    expect(await getGroupOwnerId(g.id)).toBeNull();
    expect(await getGroupOwnerId("no-existe")).toBeNull();
  });
});
