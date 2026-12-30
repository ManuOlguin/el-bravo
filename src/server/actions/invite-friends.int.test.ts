import { describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/notifications", async (orig) => ({
  ...(await orig<typeof import("@/src/server/notifications")>()),
  notify: vi.fn(async () => {}),
}));

import { inviteFriendsToGroupAction, joinGroupByInviteTokenAction, createGroupAction, kickMemberAction } from "./groups";
import { listFriendsAction } from "./social";
import { notify } from "@/src/server/notifications";
import { getOrCreateInviteCode, memberGroupByCode, previewInviteToken } from "@/src/server/groups/membership";
import { signGroupInviteToken } from "@/src/server/groups/invite-token";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";

type U = { id: string; email: string };
async function user(name: string): Promise<U> {
  return prisma.user.create({ data: { email: `${name.toLowerCase()}@t.com`, passwordHash: "x", name } });
}
async function as(u: U) {
  cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
}
async function friends(a: U, b: U) {
  await prisma.follow.createMany({ data: [{ followerId: a.id, followingId: b.id }, { followerId: b.id, followingId: a.id }] });
}
function tokenFromNotify(callIndex = 0): string {
  const data = vi.mocked(notify).mock.calls[callIndex][0].data as { href: string };
  return new URL(data.href, "http://x").searchParams.get("token")!;
}

describe("invitar amigos a un grupo", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
    vi.mocked(notify).mockClear();
  });

  async function setup() {
    const ana = await user("Ana");
    const beto = await user("Beto");
    const caro = await user("Caro");
    await friends(ana, beto);
    await prisma.follow.create({ data: { followerId: ana.id, followingId: caro.id } }); // Ana sigue a Caro, no es mutuo
    await as(ana);
    const r = await createGroupAction({ name: "Los Bravos" });
    if (!r.ok) throw new Error(r.error);
    return { ana, beto, caro, groupId: r.data.groupId };
  }

  it("listFriendsAction devuelve solo amigos mutuos", async () => {
    const { beto } = await setup();
    const r = await listFriendsAction();
    expect(r.ok && r.data).toEqual([{ id: beto.id, name: "Beto", photoUrl: null }]);
  });

  it("invitar a alguien que no es amigo da error", async () => {
    const { caro, groupId } = await setup();
    expect(await inviteFriendsToGroupAction(groupId, [caro.id])).toMatchObject({ ok: false, error: "Solo podés invitar a tus amigos." });
    expect(notify).not.toHaveBeenCalled();
  });

  it("un miembro invita si el grupo lo permite", async () => {
    const { beto, groupId } = await setup();
    await prisma.groupMember.create({ data: { groupId, userId: beto.id, role: "member" } });
    const dani = await user("Dani");
    await friends(beto, dani);
    await as(beto);
    expect(await inviteFriendsToGroupAction(groupId, [dani.id])).toMatchObject({ ok: true, message: "Mandaste 1 invitación" });
    const token = tokenFromNotify();
    // Se apaga después de mandarla: deja de valer.
    await prisma.group.update({ where: { id: groupId }, data: { membersCanInvite: false } });
    expect(await inviteFriendsToGroupAction(groupId, [dani.id])).toMatchObject({ ok: false, error: "No tenés permiso para hacer esto." });
    await as(dani);
    expect(await joinGroupByInviteTokenAction(token)).toMatchObject({ ok: false, error: expect.stringContaining("ya no es válida") });
    await prisma.group.update({ where: { id: groupId }, data: { membersCanInvite: true } });
    expect((await joinGroupByInviteTokenAction(token)).ok).toBe(true);
  });

  it("un expulsado vuelve solo con la invitación de un admin", async () => {
    const { ana, beto, groupId } = await setup();
    const dani = await user("Dani");
    await friends(beto, dani);
    await friends(ana, dani);
    await prisma.groupMember.createMany({ data: [beto, dani].map((u) => ({ groupId, userId: u.id, role: "member" as const })) });
    await as(beto);
    // Token de un miembro, emitido antes de que lo saquen y todavía sin vencer.
    const byMember = await signGroupInviteToken({ groupId, userId: dani.id, inviterId: beto.id });
    await as(ana);
    expect((await kickMemberAction(groupId, dani.id)).ok).toBe(true);
    await prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: dani.id } }, data: { respondedAt: new Date(Date.now() - 60_000) } });
    await as(beto);
    expect(await inviteFriendsToGroupAction(groupId, [dani.id])).toMatchObject({ ok: false, error: "Solo un admin puede invitar a quien expulsaron del grupo." });
    await as(dani);
    expect(await joinGroupByInviteTokenAction(byMember)).toMatchObject({ ok: false, error: "Un admin te sacó de este grupo. Pedile que te invite de nuevo." });
    await as(ana);
    expect(await inviteFriendsToGroupAction(groupId, [dani.id])).toMatchObject({ ok: true });
    const byAdmin = tokenFromNotify(vi.mocked(notify).mock.calls.length - 1);
    await as(dani);
    expect((await joinGroupByInviteTokenAction(byAdmin)).ok).toBe(true);
  });

  it("entrega la invitación como member_joined (kind: invite) y el token solo sirve a su destinatario", async () => {
    const { ana, beto, caro, groupId } = await setup();
    const r = await inviteFriendsToGroupAction(groupId, [beto.id]);
    expect(r).toMatchObject({ ok: true, data: { invited: 1 } });
    const arg = vi.mocked(notify).mock.calls[0][0];
    expect(arg).toMatchObject({ recipientIds: [beto.id], type: "member_joined", actorId: ana.id, groupId, data: { kind: "invite", groupId, inviterId: ana.id } });
    expect((arg.data as { href: string }).href).toMatch(/^\/groups\/join\?token=/);
    const token = tokenFromNotify();

    await as(caro);
    expect(await joinGroupByInviteTokenAction(token)).toMatchObject({ ok: false, error: "Esta invitación no es para vos." });
    expect(await prisma.groupMember.count({ where: { groupId, userId: caro.id } })).toBe(0);

    await as(beto);
    expect(await joinGroupByInviteTokenAction(token)).toMatchObject({ ok: true, data: { groupId } });
    expect(await prisma.groupMember.findUniqueOrThrow({ where: { groupId_userId: { groupId, userId: beto.id } } })).toMatchObject({ role: "member", status: "accepted" });
    expect((await joinGroupByInviteTokenAction("basura")).ok).toBe(false);
  });

  it("los que ya son miembros no se vuelven a invitar; un expulsado puede volver con invitación", async () => {
    const { beto, groupId } = await setup();
    await prisma.groupMember.create({ data: { groupId, userId: beto.id, role: "member" } });
    expect(await inviteFriendsToGroupAction(groupId, [beto.id])).toMatchObject({ ok: true, data: { invited: 0 } });
    expect(notify).not.toHaveBeenCalled();
    expect((await kickMemberAction(groupId, beto.id)).ok).toBe(true);
    expect(await inviteFriendsToGroupAction(groupId, [beto.id])).toMatchObject({ ok: true, data: { invited: 1 } });
    const token = tokenFromNotify();
    await as(beto);
    expect((await joinGroupByInviteTokenAction(token)).ok).toBe(true);
  });

  it("una invitación vieja no anula una expulsión posterior", async () => {
    const { ana, beto, groupId } = await setup();
    expect(await inviteFriendsToGroupAction(groupId, [beto.id])).toMatchObject({ ok: true, data: { invited: 1 } });
    const token = tokenFromNotify();
    await as(beto);
    expect((await joinGroupByInviteTokenAction(token)).ok).toBe(true);
    // Expulsión 2 s después de emitir el token (iat tiene precisión de segundos).
    await as(ana);
    expect((await kickMemberAction(groupId, beto.id)).ok).toBe(true);
    await prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId: beto.id } },
      data: { respondedAt: new Date(Date.now() + 2000) },
    });
    await as(beto);
    expect(await joinGroupByInviteTokenAction(token)).toMatchObject({ ok: false, error: expect.stringContaining("Te sacaron del grupo") });
  });

  it("la invitación deja de valer si quien la mandó ya no está en el grupo", async () => {
    const { ana, beto, groupId } = await setup();
    expect(await inviteFriendsToGroupAction(groupId, [beto.id])).toMatchObject({ ok: true, data: { invited: 1 } });
    const token = tokenFromNotify();
    await prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: ana.id } }, data: { leftAt: new Date() } });
    await as(beto);
    expect(await joinGroupByInviteTokenAction(token)).toMatchObject({ ok: false, error: expect.stringContaining("ya no es válida") });
  });

  it("la vista previa de una invitación trae los datos del grupo y quién invita", async () => {
    const { ana, beto, groupId } = await setup();
    await prisma.group.update({ where: { id: groupId }, data: { description: "El último paga el asado." } });
    const token = await signGroupInviteToken({ groupId, userId: beto.id, inviterId: ana.id });
    expect(await previewInviteToken(beto.id, token)).toEqual({
      ok: true, groupId, groupName: "Los Bravos", inviterName: "Ana", alreadyMember: false,
      preview: { name: "Los Bravos", description: "El último paga el asado.", photoUrl: null, memberCount: 1, season: null, faces: [{ photoUrl: null, initials: "A" }] },
    });
    expect(await previewInviteToken(ana.id, token)).toEqual({ ok: false, error: "Esta invitación no es para vos." });
  });

  it("memberGroupByCode: el grupo del código, solo si ya es miembro", async () => {
    const { ana, beto, groupId } = await setup();
    const { code } = await getOrCreateInviteCode(groupId, false);
    expect(await memberGroupByCode(ana.id, ` ${code.toLowerCase()} `)).toBe(groupId);
    expect(await memberGroupByCode(beto.id, code)).toBeNull();
    expect(await memberGroupByCode(ana.id, "ZZZZZZZZ")).toBeNull();
  });
});
