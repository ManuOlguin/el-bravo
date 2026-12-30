import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { makeGroup, makeUser } from "@/src/server/account/delete/testing/fixtures";
import { listPersonRoutines, listRoutinePeople, searchRoutinePeople } from "./people";

const routine = (userId: string, name: string, visibility: "public" | "private" = "public") => prisma.routine.create({ data: { userId, name, visibility } });
const follow = (followerId: string, followingId: string) => prisma.follow.create({ data: { followerId, followingId } });

beforeEach(resetDb);

describe("listRoutinePeople", () => {
  it("es la gente que seguís y la de tus grupos que tiene una rutina pública; primero a quienes seguís", async () => {
    const [yo, nacho, juli, male, otro, ex] = await Promise.all(["Yo", "Nacho", "Juli", "Male", "Otro", "Ex"].map((n) => makeUser(n)));
    await follow(yo.id, nacho.id);
    await follow(yo.id, male.id);
    await follow(otro.id, yo.id); // que te sigan no los vuelve tu gente
    const g = await makeGroup("G", [yo.id, juli.id, ex.id]);
    await prisma.groupMember.updateMany({ where: { groupId: g.id, userId: ex.id }, data: { leftAt: new Date() } });
    await routine(nacho.id, "Empuje");
    await routine(nacho.id, "Tirón");
    await routine(nacho.id, "Secreta", "private");
    await routine(juli.id, "Piernas");
    await routine(male.id, "Solo mía", "private");
    await routine(otro.id, "De otro");
    await routine(ex.id, "De alguien que se fue");
    await routine(yo.id, "La mía");

    const { people, mineCount } = await listRoutinePeople(yo.id);
    expect(people.map((p) => [p.name, p.routineCount, p.isFollowing])).toEqual([
      ["Nacho", 2, true],
      ["Juli", 1, false],
    ]);
    expect(mineCount).toBe(3); // Nacho, Male y Juli
  });

  it("con más de 40, a quienes seguís no los deja afuera la gente de tus grupos", async () => {
    const yo = await makeUser("Yo");
    const mates = await Promise.all(Array.from({ length: 40 }, (_, i) => makeUser(`A${String(i).padStart(2, "0")}`)));
    const zoe = await makeUser("Zoe");
    await makeGroup("G", [yo.id, ...mates.map((m) => m.id)]);
    await follow(yo.id, zoe.id);
    await follow(yo.id, mates[39].id); // seguida y del grupo: una sola vez
    await prisma.routine.createMany({ data: [...mates, zoe].map((u) => ({ userId: u.id, name: "Empuje", visibility: "public" as const })) });

    const { people, mineCount } = await listRoutinePeople(yo.id);
    expect(people.map((p) => p.name)).toEqual(["A39", "Zoe", ...mates.slice(0, 38).map((m) => m.name)]);
    expect(people.map((p) => p.isFollowing)).toEqual([true, true, ...Array(38).fill(false)]);
    expect(mineCount).toBe(41);
  });

  it("una cuenta desactivada o cerrada no aparece", async () => {
    const [yo, nacho] = [await makeUser("Yo"), await makeUser("Nacho")];
    await follow(yo.id, nacho.id);
    await routine(nacho.id, "Empuje");
    await prisma.user.update({ where: { id: nacho.id }, data: { isActive: false } });
    expect(await listRoutinePeople(yo.id)).toEqual({ people: [], mineCount: 0 });
  });
});

describe("searchRoutinePeople", () => {
  it("separa a tu gente de las demás personas y dice cuántas rutinas públicas tiene cada una", async () => {
    const [yo, mara, mario, marta] = await Promise.all(["Yo", "Mara", "Mario", "Marta"].map((n) => makeUser(n)));
    await follow(yo.id, mara.id);
    await makeGroup("G", [yo.id, mario.id]);
    await routine(mara.id, "A");
    await routine(marta.id, "B");
    await routine(marta.id, "C");
    const r = await searchRoutinePeople(yo.id, "mar");
    expect(r.mine.map((p) => [p.name, p.routineCount, p.isFollowing])).toEqual([["Mara", 1, true], ["Mario", 0, false]]);
    expect(r.others.map((p) => [p.name, p.routineCount])).toEqual([["Marta", 2]]);
    expect(await searchRoutinePeople(yo.id, "m")).toEqual({ mine: [], others: [] }); // menos de dos letras
  });
});

describe("listPersonRoutines", () => {
  it("trae las públicas y marca las que ya copiaste", async () => {
    const [yo, nacho] = [await makeUser("Yo"), await makeUser("Nacho")];
    const a = await routine(nacho.id, "Empuje");
    await routine(nacho.id, "Tirón");
    await routine(nacho.id, "Secreta", "private");
    await prisma.routine.create({ data: { userId: yo.id, name: "Empuje", copiedFromRoutineId: a.id } });
    const r = await listPersonRoutines(yo.id, nacho.id);
    expect(r?.person).toMatchObject({ name: "Nacho", routineCount: 2, isFollowing: false });
    expect(r?.routines.map((x) => [x.name, x.copied]).sort()).toEqual([["Empuje", true], ["Tirón", false]]);
    // Cuándo entrena su dueño lo ve solo su gente: acá no viaja ninguna fecha.
    for (const x of r!.routines) expect(Object.keys(x).sort()).toEqual(["copied", "copiedFromUserName", "exerciseCount", "groupKeys", "id", "muscles", "name", "setCount", "visibility"]);
  });

  it("de vos, de alguien que no existe o de una cuenta cerrada: nada", async () => {
    const [yo, nacho] = [await makeUser("Yo"), await makeUser("Nacho")];
    await routine(nacho.id, "Empuje");
    expect(await listPersonRoutines(yo.id, yo.id)).toBeNull();
    expect(await listPersonRoutines(yo.id, "no-existe")).toBeNull();
    await prisma.user.update({ where: { id: nacho.id }, data: { isActive: false } });
    expect(await listPersonRoutines(yo.id, nacho.id)).toBeNull();
  });
});
