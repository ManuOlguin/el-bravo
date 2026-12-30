import { describe, expect, it } from "vitest";
import { canDisqualifyClosed, canInvite, canKick, canSetRole, canStepDown, defaultSuccessor, isGroupOwner, restorableIds, type GroupPerson } from "./permissions";

const open = { ownerId: "owner", membersCanInvite: true };
const closed = { ownerId: "owner", membersCanInvite: false };
const orphan = { ownerId: null, membersCanInvite: true };
const owner: GroupPerson = { userId: "owner", role: "admin" };
const admin: GroupPerson = { userId: "admin", role: "admin" };
const admin2: GroupPerson = { userId: "admin2", role: "admin" };
const member: GroupPerson = { userId: "member", role: "member" };
const member2: GroupPerson = { userId: "member2", role: "member" };
const gone: GroupPerson = { userId: "gone", role: null };

describe("isGroupOwner", () => {
  it("compara con ownerId; un grupo sin dueño no tiene dueño", () => {
    expect([isGroupOwner(open, "owner"), isGroupOwner(open, "admin"), isGroupOwner(orphan, "owner")]).toEqual([true, false, false]);
  });
});

describe("canInvite", () => {
  it.each([
    [open, owner, true], [open, admin, true], [open, member, true], [open, gone, false],
    [closed, owner, true], [closed, admin, true], [closed, member, false],
  ])("%#", (g, actor, expected) => expect(canInvite(g, actor)).toBe(expected));
});

describe("canKick", () => {
  it.each([
    [owner, member, true], [owner, admin, true], [owner, owner, false],
    [admin, member, true], [admin, admin2, false], [admin, owner, false], [admin, admin, false],
    [member, member2, false], [member, admin, false],
  ])("%#", (actor, target, expected) => expect(canKick(open, actor, target)).toBe(expected));
  it("sin dueño, nadie saca a un admin", () => expect(canKick(orphan, admin, admin2)).toBe(false));
});

describe("canStepDown", () => {
  const people = (...list: GroupPerson[]) => list.map((p) => ({ userId: p.userId, role: p.role! }));
  it("solo un admin que no es el dueño, y siempre que quede otro", () => {
    const g = { ...open, members: people(owner, admin, member) };
    expect(["owner", "admin", "member", "gone"].map((id) => canStepDown(g, id))).toEqual([false, true, false, false]);
    expect(canStepDown({ ...orphan, members: people(admin, member) }, "admin")).toBe(false);
    expect(canStepDown({ ...orphan, members: people(admin, admin2) }, "admin")).toBe(true);
  });
});

describe("canSetRole", () => {
  it.each([
    [owner, member, "admin", true], [admin, member, "admin", true], [member, member2, "admin", false],
    [owner, admin, "member", true], [admin, admin2, "member", false],
    [admin, admin, "member", true], // renunciar al propio admin sigue como hoy
    [admin, owner, "member", false], [owner, owner, "member", false],
  ] as const)("%#", (actor, target, role, expected) => expect(canSetRole(open, actor, target, role)).toBe(expected));
});

describe("canDisqualifyClosed", () => {
  it.each([
    [owner, member, false, true], [owner, admin, false, true], [owner, member, true, true],
    [admin, member, false, true], [admin, gone, false, true], [admin, admin2, false, false], [admin, owner, false, false],
    [admin, member, true, false], [member, member2, false, false],
  ])("%#", (actor, target, published, expected) => expect(canDisqualifyClosed(open, actor, target, { published })).toBe(expected));
});

describe("defaultSuccessor", () => {
  const p = (userId: string, role: "admin" | "member", day: number) => ({ userId, role, joinedAt: new Date(Date.UTC(2026, 0, day)) });
  it("admin más antiguo, después miembro más antiguo, desempate por id", () => {
    expect(defaultSuccessor([p("m", "member", 1), p("b", "admin", 3), p("a", "admin", 2)])?.userId).toBe("a");
    expect(defaultSuccessor([p("z", "member", 2), p("y", "member", 1)])?.userId).toBe("y");
    expect(defaultSuccessor([p("b", "admin", 1), p("a", "admin", 1)])?.userId).toBe("a");
    expect(defaultSuccessor([])).toBeNull();
  });
});

describe("restorableIds", () => {
  const group = {
    ownerId: "duena",
    membersCanInvite: false,
    members: [
      { userId: "duena", role: "admin" as const },
      { userId: "admin", role: "admin" as const },
      { userId: "admin2", role: "admin" as const },
      { userId: "vuelta", role: "member" as const },
    ],
  };
  const inactive = [
    { userId: "expulsada", state: "disqualified" as const },
    { userId: "vuelta", state: "disqualified" as const },
    { userId: "admin2", state: "disqualified" as const },
    { userId: "se-fue", state: "left" as const },
  ];
  it("un admin, a los descalificados que no son admin, sigan o no en el grupo", () =>
    expect(restorableIds(group, { userId: "admin", role: "admin" }, inactive, { published: false })).toEqual(["expulsada", "vuelta"]));
  it("el dueño, a todos los descalificados", () =>
    expect(restorableIds(group, { userId: "duena", role: "admin" }, inactive, { published: false })).toEqual(["expulsada", "vuelta", "admin2"]));
  it("lo que anuló el dueño lo devuelve solo el dueño", () => {
    const byOwner = [{ userId: "expulsada", state: "disqualified" as const, annulledByOwner: true }, { userId: "vuelta", state: "disqualified" as const }];
    expect(restorableIds(group, { userId: "admin", role: "admin" }, byOwner, { published: false })).toEqual(["vuelta"]);
    expect(restorableIds(group, { userId: "duena", role: "admin" }, byOwner, { published: false })).toEqual(["expulsada", "vuelta"]);
  });
  it("ya publicada, solo el dueño", () =>
    expect(restorableIds(group, { userId: "admin", role: "admin" }, inactive, { published: true })).toEqual([]));
  it("un miembro, a nadie", () => expect(restorableIds(group, { userId: "vuelta", role: "member" }, inactive, { published: false })).toEqual([]));
});
