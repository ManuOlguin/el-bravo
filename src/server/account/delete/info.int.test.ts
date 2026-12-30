import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { getDeleteAccountInfo } from "./info";
import { makeGroup, makeUser, NOW } from "./testing/fixtures";

beforeEach(resetDb);

describe("getDeleteAccountInfo", () => {
  it("separa los grupos que hay que pasar de los que se borran", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const owned = await makeGroup("Mío", [ana.id, beto.id]);
    const solo = await makeGroup("Solo", [ana.id]);
    const empty = await makeGroup("Se fueron", [ana.id, beto.id]);
    await prisma.groupMember.updateMany({ where: { groupId: empty.id, userId: beto.id }, data: { leftAt: NOW } });
    await makeGroup("Ajeno", [beto.id, ana.id]);
    const orphan = await makeGroup("Sin dueño", [ana.id, beto.id]);
    const shared = await makeGroup("Sin dueño, dos admins", [ana.id, beto.id]);
    await prisma.group.updateMany({ where: { id: { in: [orphan.id, shared.id] } }, data: { ownerId: null } });
    await prisma.groupMember.updateMany({ where: { groupId: shared.id }, data: { role: "admin" } });
    expect(await getDeleteAccountInfo(ana.id)).toEqual({
      blocking: [{ id: owned.id, name: "Mío", why: "owner" }, { id: orphan.id, name: "Sin dueño", why: "last-admin" }],
      soloGroups: [{ id: empty.id, name: "Se fueron" }, { id: solo.id, name: "Solo" }],
    });
  });
});
