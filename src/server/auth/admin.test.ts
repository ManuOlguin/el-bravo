import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string } }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  const full = () => ({ ...session.user!, name: null, photoUrl: null, timezone: "America/Argentina/Buenos_Aires" });
  return {
    requireUser: async () => {
      if (!session.user) throw new AuthError("UNAUTHENTICATED");
      return full();
    },
    requirePageUser: async () => {
      if (!session.user) throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
      return full();
    },
  };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));

import { isAdmin, requireAdmin, requireAdminPage } from "./admin";

afterEach(() => {
  delete process.env.ADMIN_EMAILS;
  session.user = null;
});

describe("isAdmin", () => {
  it("lee ADMIN_EMAILS separada por comas, sin espacios ni mayúsculas", () => {
    process.env.ADMIN_EMAILS = " Admin@Bravo.test , otra@bravo.test,,";
    expect(isAdmin({ email: "admin@bravo.test" })).toBe(true);
    expect(isAdmin({ email: "OTRA@bravo.test" })).toBe(true);
    expect(isAdmin({ email: "nadie@bravo.test" })).toBe(false);
  });

  it("sin la variable nadie es admin", () => {
    expect(isAdmin({ email: "admin@bravo.test" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

describe("requireAdmin / requireAdminPage", () => {
  it("acciones: sin sesión pide login; logueado sin ser admin → NOT_FOUND; admin pasa", async () => {
    await expect(requireAdmin()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    session.user = { id: "u1", email: "comun@bravo.test" };
    await expect(requireAdmin()).rejects.toMatchObject({ code: "NOT_FOUND" });
    process.env.ADMIN_EMAILS = "comun@bravo.test";
    await expect(requireAdmin()).resolves.toMatchObject({ id: "u1" });
  });

  it("página: no admin → 404", async () => {
    session.user = { id: "u1", email: "comun@bravo.test" };
    await expect(requireAdminPage()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    process.env.ADMIN_EMAILS = "comun@bravo.test";
    await expect(requireAdminPage()).resolves.toMatchObject({ id: "u1" });
  });
});
