import { beforeEach, describe, expect, it } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { applyOwners, pickOwner, planOwners, printOwners, revertOwners, type OwnerChange } from "./assign-group-owners";

const d = (day: number) => new Date(Date.UTC(2026, 10, day));
const user = (name: string) => prisma.user.create({ data: { email: `${name}@x.com`, passwordHash: "x", name } });
type M = { id: string; role?: "admin" | "member"; day: number; left?: boolean };
const group = (name: string, createdBy: string | null, members: M[], ownerId?: string) =>
  prisma.group.create({
    data: {
      name, createdBy, ownerId,
      members: { create: members.map((m) => ({ userId: m.id, role: m.role ?? "member", joinedAt: d(m.day), leftAt: m.left ? d(20) : null })) },
    },
  });
const run = async () => {
  let saved: OwnerChange[] = [];
  await applyOwners(await planOwners(), (x) => (saved = x));
  return saved;
};
const state = async () => ({
  groups: await prisma.group.findMany({ orderBy: { name: "asc" }, select: { name: true, ownerId: true } }),
  roles: await prisma.groupMember.findMany({ orderBy: { id: "asc" }, select: { id: true, role: true, leftAt: true } }),
});

describe("pickOwner", () => {
  const m = (userId: string, role: "admin" | "member", day: number) => ({ userId, role, joinedAt: d(day) });
  it("quien lo creó, si sigue siendo admin", () => expect(pickOwner("b", [m("a", "admin", 1), m("b", "admin", 2)])).toEqual({ userId: "b", reason: "creator" }));
  it("si ya no es admin, el admin más antiguo", () =>
    expect(pickOwner("b", [m("b", "member", 1), m("c", "admin", 3), m("a", "admin", 2)])).toEqual({ userId: "a", reason: "oldest_admin" }));
  it("sin admins, el miembro más antiguo; el empate se define por id", () =>
    expect(pickOwner(null, [m("b", "member", 1), m("a", "member", 1)])).toEqual({ userId: "a", reason: "oldest_member" }));
  it("sin nadie, null", () => expect(pickOwner("a", [])).toBeNull());
});

describe("assign-group-owners", () => {
  beforeEach(resetDb);

  it("pone dueño, sube a admin a quien haga falta y se puede deshacer", async () => {
    const [ana, beto, caro] = [await user("Ana"), await user("Beto"), await user("Caro")];
    await group("1 creador", ana.id, [{ id: ana.id, role: "admin", day: 2 }, { id: beto.id, role: "admin", day: 1 }]);
    await group("2 creador se fue", ana.id, [{ id: ana.id, role: "admin", day: 1, left: true }, { id: beto.id, role: "admin", day: 2 }]);
    await group("3 sin admins", null, [{ id: beto.id, day: 3 }, { id: caro.id, day: 2 }]);
    await group("4 vacío", ana.id, [{ id: ana.id, role: "admin", day: 1, left: true }]);
    const before = await state();

    const plan = await planOwners();
    expect(await state()).toEqual(before); // simular no escribe
    expect(plan.changes.map((c) => [c.groupName, c.userName, c.reason, c.promote])).toEqual([
      ["1 creador", "Ana", "creator", false],
      ["2 creador se fue", "Beto", "oldest_admin", false],
      ["3 sin admins", "Caro", "oldest_member", true],
    ]);
    expect(plan.withoutMembers.map((g) => g.name)).toEqual(["4 vacío"]);
    const lines: string[] = [];
    printOwners(plan, (l) => lines.push(l));
    expect(lines.join("\n")).toContain("Caro: es el miembro más antiguo; no había admins → pasa a admin");

    const saved = await run();
    expect((await state()).groups.map((g) => g.ownerId)).toEqual([ana.id, beto.id, caro.id, null]);
    expect(await prisma.groupMember.count({ where: { userId: caro.id, role: "admin" } })).toBe(1);
    expect((await planOwners()).changes).toEqual([]); // la segunda pasada no encuentra nada

    await revertOwners(saved, () => {});
    expect(await state()).toEqual(before);
  });

  it("la segunda pasada corrige a un dueño que salió con el código viejo", async () => {
    const [ana, beto] = [await user("Ana"), await user("Beto")];
    const g = await group("G", ana.id, [{ id: ana.id, role: "admin", day: 1, left: true }, { id: beto.id, role: "admin", day: 2 }], ana.id);
    const saved = await run();
    expect(saved).toMatchObject([{ groupId: g.id, previousOwnerId: ana.id, userId: beto.id }]);
    await revertOwners(saved, () => {});
    expect((await state()).groups).toEqual([{ name: "G", ownerId: ana.id }]);
  });

  it("si el elegido salió del grupo antes de escribir, no lo pone y lo dice", async () => {
    const [ana, beto] = [await user("Ana"), await user("Beto")];
    const g = await group("G", ana.id, [{ id: ana.id, role: "admin", day: 1 }, { id: beto.id, role: "admin", day: 2 }]);
    const plan = await planOwners();
    await prisma.groupMember.updateMany({ where: { groupId: g.id, userId: ana.id }, data: { leftAt: d(21) } });
    const lines: string[] = [];
    await applyOwners(plan, () => {}, (l) => lines.push(l));
    expect(lines).toEqual(["  G: Ana ya no es admin del grupo, no se toca. Corré el script de nuevo."]);
    expect((await state()).groups[0].ownerId).toBeNull();
    await run();
    expect((await state()).groups[0].ownerId).toBe(beto.id);
  });

  it("deshacer respeta a un dueño elegido después", async () => {
    const [ana, beto] = [await user("Ana"), await user("Beto")];
    const g = await group("G", null, [{ id: ana.id, day: 1 }, { id: beto.id, role: "member", day: 2 }]);
    const saved = await run();
    await prisma.group.update({ where: { id: g.id }, data: { ownerId: beto.id } });
    const lines: string[] = [];
    await revertOwners(saved, (l) => lines.push(l));
    expect(lines).toEqual(["  G: el dueño cambió después, no se toca"]);
    expect((await state()).groups[0].ownerId).toBe(beto.id);
    expect(await prisma.groupMember.count({ where: { userId: ana.id, role: "admin" } })).toBe(1);
  });
});
