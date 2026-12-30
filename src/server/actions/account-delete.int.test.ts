import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (task: () => unknown) => void later.push(task) }));
vi.mock("@/src/server/media/storage", async () => (await import("@/src/server/account/delete/testing/storage-mock")).storageMock);
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { DELETED_COOKIE } from "@/src/server/account/delete/confirm";
import { makeCategory, makeGroup, makeUser, MONDAY, train } from "@/src/server/account/delete/testing/fixtures";
import { hashPassword } from "@/src/server/account/passwords";
import { __clearRateLimits } from "@/src/server/account/rate-limit";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { getSession } from "@/src/server/auth/dal";
import { deleteAccountAction } from "./account-delete";

const PASSWORD = "clave-de-prueba";
let passwordHash: string;

async function signedIn() {
  passwordHash ??= await hashPassword(PASSWORD);
  const ana = await makeUser("Ana", { passwordHash });
  const token = await signSessionToken({ userId: ana.id, email: ana.email, ver: ana.tokenVersion });
  cookieJar.set(SESSION_COOKIE, token);
  return { ana, token };
}
const alive = async (id: string) => !(await prisma.user.findUniqueOrThrow({ where: { id } })).deletedAt;

beforeEach(async () => {
  await resetDb();
  resetNextMocks();
  __clearRateLimits();
  later.length = 0;
});

describe("deleteAccountAction", () => {
  it("contraseña mal: error en el campo y la cuenta sigue", async () => {
    const { ana } = await signedIn();
    expect(await deleteAccountAction({ password: "otra", confirmation: "BORRAR" })).toEqual({
      ok: false, error: "La contraseña no es correcta.", fieldErrors: { password: ["La contraseña no es correcta."] },
    });
    expect(await alive(ana.id)).toBe(true);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(true);
  });

  it("sin la palabra no compara la contraseña ni borra", async () => {
    const { ana } = await signedIn();
    expect(await deleteAccountAction({ password: PASSWORD, confirmation: "borra" })).toMatchObject({ ok: false, fieldErrors: { confirmation: ["Escribí BORRAR."] } });
    expect(await alive(ana.id)).toBe(true);
  });

  it("al sexto intento se bloquea, aunque la contraseña sea la correcta", async () => {
    const { ana } = await signedIn();
    for (let i = 0; i < 5; i++) await deleteAccountAction({ password: `mala-${i}`, confirmation: "BORRAR" });
    expect(await deleteAccountAction({ password: PASSWORD, confirmation: "BORRAR" })).toEqual({ ok: false, error: "Demasiados intentos. Probá de nuevo en 15 minutos." });
    expect(await alive(ana.id)).toBe(true);
  });

  it("el límite es de cada cuenta: los errores de una no frenan a otra", async () => {
    await signedIn();
    for (let i = 0; i < 5; i++) await deleteAccountAction({ password: `mala-${i}`, confirmation: "BORRAR" });
    const { ana: otra } = await signedIn();
    expect(await deleteAccountAction({ password: PASSWORD, confirmation: "BORRAR" })).toEqual({ ok: true, data: undefined });
    expect(await alive(otra.id)).toBe(false);
  });

  it("la contraseña correcta vuelve a dejar los cinco intentos", async () => {
    const { ana } = await signedIn();
    await makeGroup("Los Bravos", [ana.id, (await makeUser("Beto")).id]); // con la clave bien no se borra: hay más intentos
    const attempt = (password: string) => deleteAccountAction({ password, confirmation: "BORRAR" });
    for (let i = 0; i < 4; i++) await attempt(`mala-${i}`);
    expect(await attempt(PASSWORD)).toMatchObject({ ok: false, error: expect.stringContaining("Sos dueño") });
    for (let i = 0; i < 5; i++) expect(await attempt(`otra-${i}`)).toMatchObject({ ok: false, error: "La contraseña no es correcta." });
    expect(await attempt(PASSWORD)).toMatchObject({ ok: false, error: expect.stringContaining("Demasiados intentos") });
  });

  it("dueña de un grupo con gente: lo dice y no borra", async () => {
    const { ana } = await signedIn();
    await makeGroup("Los Bravos", [ana.id, (await makeUser("Beto")).id]);
    expect(await deleteAccountAction({ password: PASSWORD, confirmation: "BORRAR" })).toEqual({
      ok: false, error: "Sos dueño de Los Bravos. Antes de borrar tu cuenta, pasale el grupo a otra persona.",
    });
    expect(await alive(ana.id)).toBe(true);
  });

  it("cierra la cuenta y la sesión en todos los aparatos sin esperar a que se borre el contenido", async () => {
    const { ana, token } = await signedIn();
    await train(ana.id, (await makeCategory()).id, MONDAY, 1);
    expect(await deleteAccountAction({ password: PASSWORD, confirmation: " borrar " })).toEqual({ ok: true, data: undefined });
    expect(await alive(ana.id)).toBe(false);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect(cookieJar.get(DELETED_COOKIE)).toBe("1");
    cookieJar.set(SESSION_COOKIE, token); // otro aparato con la sesión vieja
    expect(await getSession()).toBeNull();

    expect(await prisma.activity.count()).toBe(1);
    expect(later).toHaveLength(1);
    expect(await later[0]()).toBe(true);
    expect(await prisma.activity.count()).toBe(0);
  });
});
