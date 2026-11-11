import "server-only";
import { notFound } from "next/navigation";
import { requirePageUser, requireUser, type SessionUser } from "./dal";
import { AuthError } from "./errors";

/**
 * Admins del catálogo (spec rutinas R5): emails de `ADMIN_EMAILS`, separados por coma. Sin roles en la DB.
 * Se lee en cada llamada (barato, y los tests pueden cambiar la variable).
 */
export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isAdmin(user: { email: string } | null | undefined): boolean {
  return !!user && adminEmails().has(user.email.trim().toLowerCase());
}

/**
 * Para Server Actions: sin sesión → `AuthError("UNAUTHENTICATED")` ("Tenés que iniciar sesión.");
 * con sesión sin ser admin → `AuthError("NOT_FOUND")` ("No encontramos lo que buscabas.", como un 404).
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isAdmin(user)) throw new AuthError("NOT_FOUND");
  return user;
}

/** Para páginas: sin sesión → /login; sin ser admin → 404 (no se revela que la página existe). */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await requirePageUser();
  if (!isAdmin(user)) notFound();
  return user;
}
