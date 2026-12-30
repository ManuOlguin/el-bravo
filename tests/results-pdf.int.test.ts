import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { POINTS, blindSeason } from "@/tests/setup/blind-season";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/server/seasons/pdf/document", async (orig) => {
  const real = await orig<typeof import("@/src/server/seasons/pdf/document")>();
  return { ...real, renderResultsPdf: vi.fn(real.renderResultsPdf) };
});

import { requestResultsPdfAction } from "@/src/server/actions/seasons";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { renderResultsPdf } from "@/src/server/seasons/pdf/document";
import { signPdfToken } from "@/src/server/seasons/pdf/token";
import { GET as GET_JSON } from "@/app/api/seasons/[seasonId]/results.json/route";
import { GET } from "@/app/api/seasons/[seasonId]/results.pdf/route";

type Person = { id: string; email: string };
const as = async (u: Person | null) => (u ? void cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 })) : void cookieJar.delete(SESSION_COOKIE));
const get = (url: string, seasonId: string) => GET(new Request(`http://localhost${url}`), { params: Promise.resolve({ seasonId }) });
const getData = (url: string, seasonId: string) => GET_JSON(new Request(`http://localhost${url}`), { params: Promise.resolve({ seasonId }) });
const opening = (id: string) =>
  prisma.season.findUniqueOrThrow({ where: { id }, select: { resultsOpenedAt: true, resultsOpenedById: true, resultsDelivery: true } });
const UNTOUCHED = { resultsOpenedAt: null, resultsOpenedById: null, resultsDelivery: null };
const errorOf = async (r: Response) => ((await r.json()) as { error: string }).error;

beforeEach(async () => {
  await resetDb();
  resetNextMocks();
});

describe("PDF de resultados", () => {
  it("lo baja quien lo pidió, una sola vez", async () => {
    const { users, season } = await blindSeason("hidden", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    expect(await opening(season.id)).toEqual(UNTOUCHED); // pedirlo no abre nada
    const first = await get(r.data.url, season.id);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("application/pdf");
    expect(first.headers.get("cache-control")).toBe("private, no-store");
    expect(first.headers.get("content-disposition")).toContain("filename*=UTF-8''Verano.pdf");
    expect(Buffer.from(await first.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect(await opening(season.id)).toMatchObject({ resultsOpenedAt: expect.any(Date), resultsOpenedById: users.flor.id, resultsDelivery: "in_person" });

    const again = await get(r.data.url, season.id);
    expect(again.status).toBe(403);
    expect(await errorOf(again)).toBe("El link ya se usó. Volvé a descargarlo desde la app.");
  });

  it("si el PDF no sale, no queda como abierta y el mismo link sirve", async () => {
    const { users, season } = await blindSeason("all", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    vi.mocked(renderResultsPdf).mockRejectedValueOnce(new Error("sin letra"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await get(r.data.url, season.id);
    quiet.mockRestore();
    expect(failed.status).toBe(500);
    expect(await errorOf(failed)).toBe("No se pudo armar el PDF. Probá de nuevo.");
    expect(await opening(season.id)).toEqual(UNTOUCHED);
    expect((await get(r.data.url, season.id)).status).toBe(200);
  });

  it("dos pedidos a la vez con el mismo link: uno solo lo baja", async () => {
    const { users, season } = await blindSeason("all", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    const both = await Promise.all([get(r.data.url, season.id), get(r.data.url, season.id)]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 403]);
  });

  it("nadie más: ni un miembro, ni otra persona con el link, ni sin sesión; y el intento no gasta el link", async () => {
    const { users, outsider, season } = await blindSeason("all", "closed");
    await prisma.groupMember.updateMany({ where: { userId: users.nacho.id }, data: { role: "admin" } });
    for (const who of [users.fede, users.juli, outsider, null]) {
      await as(who);
      expect((await requestResultsPdfAction(season.id)).ok).toBe(false);
    }
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    for (const who of [users.fede, users.nacho, users.juli, outsider, null]) {
      await as(who);
      expect((await get(r.data.url, season.id)).status).toBe(403);
    }
    await as(users.flor);
    expect((await get(`/api/seasons/${season.id}/results.pdf`, season.id)).status).toBe(403);
    expect((await get(r.data.url, "otra")).status).toBe(403);
    expect((await get(r.data.url, season.id)).status).toBe(200);
  });

  it("a quien le sacaron el admin después de pedirlo, su propio link no le sirve", async () => {
    const { users, group, season } = await blindSeason("all", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    const role = (value: "admin" | "member") => prisma.groupMember.update({ where: { groupId_userId: { groupId: group.id, userId: users.flor.id } }, data: { role: value } });
    await role("member");
    const refused = await get(r.data.url, season.id);
    expect(refused.status).toBe(403);
    expect(await errorOf(refused)).toBe("No tenés permiso para hacer esto.");
    expect(await opening(season.id)).toEqual(UNTOUCHED);
    await role("admin");
    expect((await get(r.data.url, season.id)).status).toBe(200);
  });

  it("el link de una temporada no baja otra del mismo grupo, aunque también esté cerrada", async () => {
    const { users, group, season } = await blindSeason("all", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id);
    if (!r.ok) throw new Error(r.error);
    const asked = await prisma.season.findUniqueOrThrow({ where: { id: season.id } });
    // Con el mismo pedido guardado: lo único que la frena es de qué temporada es el link.
    const other = await prisma.season.create({
      data: { groupId: group.id, name: "Otoño", startDate: new Date("2026-08-03"), endDate: new Date("2026-08-30"), resultsReveal: "manual", finalizedAt: new Date("2026-09-01"), resultsPdfNonce: asked.resultsPdfNonce },
    });
    const refused = await get(r.data.url.replace(season.id, other.id), other.id);
    expect(refused.status).toBe(403);
    expect(await opening(other.id)).toEqual(UNTOUCHED);
    expect((await get(r.data.url, season.id)).status).toBe(200);
  });

  it("pedirlo de nuevo invalida el link anterior; reabierta, no hay PDF", async () => {
    const { users, season } = await blindSeason("all", "closed");
    await as(users.flor);
    const [a, b] = [await requestResultsPdfAction(season.id), await requestResultsPdfAction(season.id)];
    if (!a.ok || !b.ok) throw new Error("no lo dio");
    expect((await get(a.data.url, season.id)).status).toBe(403);
    await prisma.season.update({ where: { id: season.id }, data: { finalizedAt: null } });
    expect((await get(b.data.url, season.id)).status).toBe(404);
    const forged = await signPdfToken({ seasonId: season.id, userId: users.flor.id, nonce: "inventado" });
    await prisma.season.update({ where: { id: season.id }, data: { finalizedAt: new Date() } });
    expect((await get(`/x?token=${forged}`, season.id)).status).toBe(403);
  });
});

describe("archivo de datos", () => {
  it("con las mismas reglas que el PDF: lo baja quien lo pidió, una sola vez, y abre los resultados", async () => {
    const { users, season } = await blindSeason("hidden", "closed");
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id, "json");
    if (!r.ok) throw new Error(r.error);
    expect(r.data).toEqual({ url: expect.stringContaining(`/api/seasons/${season.id}/results.json?token=`), fileName: "Verano.json" });
    expect(await opening(season.id)).toEqual(UNTOUCHED);
    const first = await getData(r.data.url, season.id);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(first.headers.get("cache-control")).toBe("private, no-store");
    expect(first.headers.get("content-disposition")).toContain("filename*=UTF-8''Verano.json");
    expect(await first.json()).toMatchObject({ temporada: { nombre: "Verano" }, tablaFinal: [{ puesto: 1, nombre: "Flor" }, { nombre: "Nacho" }, { nombre: "Fede" }, { nombre: "Maca" }] });
    expect(await opening(season.id)).toMatchObject({ resultsOpenedById: users.flor.id, resultsDelivery: "in_person" });
    expect((await getData(r.data.url, season.id)).status).toBe(403);
    expect((await get(r.data.url, season.id)).status).toBe(403);
  });

  it("ni un miembro, ni otra persona con el link, ni sin sesión; lo de un descalificado no sale", async () => {
    const { users, outsider, season } = await blindSeason("all", "closed");
    for (const who of [users.fede, users.juli, outsider, null]) {
      await as(who);
      expect((await requestResultsPdfAction(season.id, "json")).ok).toBe(false);
    }
    await as(users.flor);
    const r = await requestResultsPdfAction(season.id, "json");
    if (!r.ok) throw new Error(r.error);
    for (const who of [users.fede, outsider, null]) {
      await as(who);
      expect((await getData(r.data.url, season.id)).status).toBe(403);
    }
    expect(await opening(season.id)).toEqual(UNTOUCHED);
    await as(users.flor);
    const text = await (await getData(r.data.url, season.id)).text();
    expect(text).not.toContain(String(POINTS.leo));
    expect(text).not.toContain("@t.com");
  });
});
