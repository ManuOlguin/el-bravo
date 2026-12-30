import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "UA de prueba" }) }));
const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string } }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  const requireUser = async () => {
    if (!session.user) throw new AuthError("UNAUTHENTICATED");
    return session.user;
  };
  return { AuthError, requireUser, requirePageUser: requireUser };
});

import { CHANGELOG_VERSION } from "@/src/features/home/changelog";
import { markProblemReportReadAction, submitProblemReportAction } from "./support";

const send = (text: string, extra: { route?: string; mediaKey?: string } = {}) =>
  submitProblemReportAction({ text, route: "/group/g1", ...extra });

describe("reportes", () => {
  beforeEach(async () => {
    await resetDb();
    vi.unstubAllEnvs();
    session.user = await prisma.user.create({ data: { email: "ana@test.com", passwordHash: "x", name: "Ana" } });
  });

  it("guarda el texto, la pantalla, la versión, el aparato y tu foto", async () => {
    const mediaKey = `reports/${session.user!.id}/abc.webp`;
    expect((await send("  Quedó cargando  ", { mediaKey })).ok).toBe(true);
    expect(await prisma.problemReport.findFirstOrThrow()).toMatchObject({
      userId: session.user!.id, text: "Quedó cargando", route: "/group/g1", appVersion: CHANGELOG_VERSION, userAgent: "UA de prueba", mediaKey, readAt: null,
    });
  });

  it("una pantalla con parámetros no entra: pueden llevar un código", async () => {
    expect((await send("Algo", { route: "/groups/join?code=SECRETO" })).ok).toBe(false);
    expect(await prisma.problemReport.count()).toBe(0);
  });

  it("sin texto no guarda", async () => {
    expect(await send("   ")).toMatchObject({ ok: false, error: "Escribí qué pasó antes de enviarlo." });
    expect(await prisma.problemReport.count()).toBe(0);
  });

  it("no acepta una foto que no es tuya", async () => {
    for (const mediaKey of ["avatars/otro/abc.webp", "reports/otro/abc.webp", `reports/${session.user!.id}/../otro/abc.webp`]) {
      expect((await send("Con foto", { mediaKey })).ok).toBe(false);
    }
  });

  it("repetir el mismo no duplica, y el sexto distinto en una hora se frena", async () => {
    for (const t of ["a", "a", "b", "c", "d", "e"]) expect((await send(t)).ok).toBe(true);
    expect(await prisma.problemReport.count()).toBe(5);
    expect(await send("f")).toMatchObject({ ok: false, error: "Ya mandaste varios. Probá de nuevo en un rato." });
  });

  it("todos a la vez tampoco pasan el límite ni se duplican", async () => {
    const sent = await Promise.all(["a", "a", "b", "c", "d", "e", "f", "g"].map((t) => send(t)));
    const rows = await prisma.problemReport.findMany({ select: { text: true } });
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map((r) => r.text)).size).toBe(5);
    expect(sent.filter((r) => !r.ok).length).toBeGreaterThanOrEqual(2);
  });

  it("reintentar con una foto que antes no estaba la suma al mismo", async () => {
    const mediaKey = `reports/${session.user!.id}/abc.webp`;
    await send("a");
    await send("a", { mediaKey });
    expect(await prisma.problemReport.findMany({ select: { text: true, mediaKey: true } })).toEqual([{ text: "a", mediaKey }]);
  });

  it("sin sesión no guarda", async () => {
    session.user = null;
    expect((await send("Algo")).ok).toBe(false);
    expect(await prisma.problemReport.count()).toBe(0);
  });

  it("solo quien administra lo marca leído", async () => {
    await send("Algo");
    const { id } = await prisma.problemReport.findFirstOrThrow();
    expect((await markProblemReportReadAction(id)).ok).toBe(false);
    vi.stubEnv("ADMIN_EMAILS", "ana@test.com");
    expect((await markProblemReportReadAction(id)).ok).toBe(true);
    expect((await prisma.problemReport.findFirstOrThrow()).readAt).not.toBeNull();
  });
});
