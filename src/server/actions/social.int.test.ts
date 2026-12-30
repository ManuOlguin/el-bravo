import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { followingAmongAction } from "./social";

const person = (name: string) => prisma.user.create({ data: { email: `${name}@t.com`, passwordHash: "x", name } });
const as = async (u: { id: string; email: string }) => cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));

describe("followingAmongAction", () => {
  beforeEach(async () => {
    await resetDb();
    resetNextMocks();
  });

  it("contesta por quien tiene la sesión, no por otra persona", async () => {
    const [me, other, a, b] = [await person("me"), await person("other"), await person("a"), await person("b")];
    await prisma.follow.createMany({ data: [{ followerId: me.id, followingId: a.id }, { followerId: other.id, followingId: b.id }] });
    await as(me);
    expect(await followingAmongAction([a.id, b.id])).toEqual({ ok: true, data: [a.id] });
    await as(other);
    expect(await followingAmongAction([a.id, b.id])).toEqual({ ok: true, data: [b.id] });
  });

  it("valida la lista: hasta 50 ids de texto", async () => {
    await as(await person("me"));
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`);
    expect(await followingAmongAction(ids(50))).toEqual({ ok: true, data: [] });
    expect((await followingAmongAction(ids(51))).ok).toBe(false);
    expect((await followingAmongAction("u1" as unknown as string[])).ok).toBe(false);
    expect((await followingAmongAction([{ not: "" }] as unknown as string[])).ok).toBe(false);
  });
});
