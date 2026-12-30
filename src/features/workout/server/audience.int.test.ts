import { beforeEach, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { getAudience } from "./audience";

beforeEach(resetDb);

const person = (name: string, isActive = true) =>
  prisma.user.create({ data: { email: `${name}@e.com`, passwordHash: "x", name, isActive } });

it("seguidores y compañeros de grupo, cada uno una vez; sin quienes se fueron ni cuentas inactivas", async () => {
  const [me, flor, nacho, gone, off, stranger] = await Promise.all([
    person("yo"), person("Flor"), person("Nacho"), person("Ido"), person("Baja", false), person("Nadie"),
  ]);
  await prisma.follow.createMany({ data: [flor, off].map((u) => ({ followerId: u.id, followingId: me.id })) });
  await prisma.follow.create({ data: { followerId: me.id, followingId: stranger.id } });
  const group = await prisma.group.create({ data: { name: "G", inviteCode: "CODIGO1" } });
  await prisma.groupMember.createMany({
    data: [
      { groupId: group.id, userId: me.id, role: "admin" },
      { groupId: group.id, userId: flor.id, role: "member" },
      { groupId: group.id, userId: nacho.id, role: "member" },
      { groupId: group.id, userId: gone.id, role: "member", leftAt: new Date() },
    ],
  });
  const a = await getAudience(me.id);
  expect(a.total).toBe(2);
  expect(a.names.map((n) => n.name)).toEqual(["Flor", "Nacho"]);
});
