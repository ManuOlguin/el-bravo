import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { isOversizedServerAction } from "@/src/server/http/action-body-limit";

// Chequeo optimista (solo firma del JWT, sin DB). La autorización real está en src/server/auth/dal.ts.
const PUBLIC = [
  /^\/login$/,
  /^\/register$/,
  /^\/forgot-password$/,
  /^\/reset-password$/,
  /^\/licenses$/,
  /^\/api\/health$/,
  /^\/api\/cron\//,
  /^\/manifest\.webmanifest$/,
  /^\/sw\.js$/,
];
const AUTH_PAGES = [/^\/login$/, /^\/register$/];

/** El link de invitación con código muestra una vista previa sin cuenta; sin código, pide sesión. */
function isPublic(url: URL) {
  if (url.pathname === "/groups/join") return !!url.searchParams.get("code");
  return PUBLIC.some((r) => r.test(url.pathname));
}
const COOKIE = process.env.JWT_COOKIE_NAME || "elbravo_token";

async function isLoggedIn(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token || !process.env.JWT_SECRET) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
    return true;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Antes de todo: Next lee el body de la acción entero antes de correrla (ver action-body-limit.ts).
  if (isOversizedServerAction({ method: req.method, pathname, headers: req.headers })) {
    return new NextResponse("Request too large", { status: 413 });
  }
  const loggedIn = await isLoggedIn(req);
  const reqHeaders = new Headers(req.headers);
  reqHeaders.set("x-pathname", pathname + search);

  if (AUTH_PAGES.some((r) => r.test(pathname)) && loggedIn) {
    // `expired=1` (lo agrega dal.ts): la firma es válida pero la sesión fue revocada. Se muestra
    // /login y se borra la cookie vieja (solo en GET: en el POST del login la acción escribe la nueva).
    if (req.nextUrl.searchParams.get("expired") === "1") {
      const res = NextResponse.next({ request: { headers: reqHeaders } });
      if (req.method === "GET") res.cookies.delete(COOKIE);
      return res;
    }
    return NextResponse.redirect(new URL("/home", req.url));
  }
  if (isPublic(req.nextUrl) || loggedIn) {
    return NextResponse.next({ request: { headers: reqHeaders } });
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Tenés que iniciar sesión." }, { status: 401 });
  }
  const url = new URL("/login", req.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico|txt)$).*)"],
};
