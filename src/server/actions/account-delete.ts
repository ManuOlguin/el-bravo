"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import { prisma } from "@/src/lib/db";
import { closeAccount, DeleteAccountError, finishDeletedAccount } from "@/src/server/account/delete";
import { DELETED_COOKIE, DELETED_COOKIE_PATH, deleteAccountSchema } from "@/src/server/account/delete/confirm";
import { verifyPassword } from "@/src/server/account/passwords";
import { rateLimit, resetRateLimit, retryAfterMinutes } from "@/src/server/account/rate-limit";
import { requireUser } from "@/src/server/auth/dal";
import { clearSessionCookie } from "@/src/server/auth/session";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";

const PASSWORD_LIMIT = { max: 5, windowMs: 15 * 60_000 }; // por cuenta: quien tiene el teléfono no puede probar claves
const BAD_PASSWORD = "La contraseña no es correcta.";

export async function deleteAccountAction(input: { password: string; confirmation: string }): Promise<ActionResult<void>> {
  return runAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(deleteAccountSchema, input);
    if (!parsed.ok) return parsed.result;

    const key = `delete-account:${me.id}`;
    const limit = rateLimit(key, PASSWORD_LIMIT);
    if (!limit.ok) return fail(`Demasiados intentos. Probá de nuevo en ${retryAfterMinutes(limit.retryAfterS)} minutos.`);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { passwordHash: true } });
    if (!(await verifyPassword(parsed.data.password, user.passwordHash))) return fail(BAD_PASSWORD, { password: [BAD_PASSWORD] });
    resetRateLimit(key);

    let closed: Awaited<ReturnType<typeof closeAccount>>;
    try {
      closed = await closeAccount(me.id, new Date());
    } catch (e) {
      if (e instanceof DeleteAccountError) return fail(e.userMessage);
      throw e; // la transacción se deshizo: la cuenta sigue entera
    }
    // La cuenta ya no existe: primero las cookies, para que un corte no deje la pantalla diciendo otra cosa.
    after(() => finishDeletedAccount(me.id, closed ?? {}));
    await clearSessionCookie();
    (await cookies()).set(DELETED_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: DELETED_COOKIE_PATH,
      maxAge: 5 * 60,
    });
    return ok(undefined);
  });
}
