import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { makeCategory, makeGroup, makeUser } from "@/src/server/account/delete/testing/fixtures";
import { getWorkoutFor } from "./viewer";

const follow = (followerId: string, followingId: string) => prisma.follow.create({ data: { followerId, followingId } });

async function setup() {
  const [ana, seguidor, seguido, companero, ex, nadie] = await Promise.all(["Ana", "Seguidor", "Seguido", "Companero", "Ex", "Nadie"].map((n) => makeUser(n)));
  await follow(seguidor.id, ana.id);
  await follow(ana.id, seguido.id); // que Ana lo siga no le abre lo de Ana
  const group = await makeGroup("G", [ana.id, companero.id, ex.id]);
  await prisma.groupMember.updateMany({ where: { groupId: group.id, userId: ex.id }, data: { leftAt: new Date() } });
  const w = await prisma.activity.create({
    data: { userId: ana.id, activityCategoryId: (await makeCategory()).id, startedAt: new Date("2026-12-28T21:00:00Z"), durationMinutes: 40, notes: "PRIVADA", publicNote: "Para todos",
      exercises: { create: [{ position: 0, notes: "PRIVADA del ejercicio", exercise: { create: { slug: "press-banca", name: "Press banca" } } }] } },
  });
  return { ana, seguidor, seguido, companero, ex, nadie, w };
}

beforeEach(resetDb);

describe("quién ve las notas de un entrenamiento", () => {
  it("su dueño ve las dos", async () => {
    const { ana, w } = await setup();
    expect(await getWorkoutFor(ana.id, w.id)).toMatchObject({ publicNote: "Para todos", notes: "PRIVADA", exercises: [{ notes: "PRIVADA del ejercicio" }] });
  });

  it.each(["seguidor", "companero"] as const)("%s ve la pública y la privada ni viaja", async (who) => {
    const s = await setup();
    const seen = await getWorkoutFor(s[who].id, s.w.id);
    expect(seen).toMatchObject({ publicNote: "Para todos", notes: null, exercises: [{ notes: null }] });
    expect(JSON.stringify(seen)).not.toContain("PRIVADA");
  });

  it.each(["seguido", "ex", "nadie"] as const)("%s no ve ninguna: no ve el entrenamiento", async (who) => {
    const s = await setup();
    expect(await getWorkoutFor(s[who].id, s.w.id)).toBeNull();
  });

  it("con la cuenta de su dueño cerrada, no la ve nadie", async () => {
    const { ana, seguidor, companero, w } = await setup();
    await prisma.user.update({ where: { id: ana.id }, data: { deletedAt: new Date(), isActive: false } });
    for (const v of [seguidor, companero]) expect(await getWorkoutFor(v.id, w.id)).toBeNull();
  });
});
