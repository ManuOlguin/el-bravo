import "server-only";
import { SignJWT, jwtVerify } from "jose";

// Descarga del PDF de resultados. `aud` propio: no sirve como sesión ni como invitación.
const AUDIENCE = "elbravo:results-pdf";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("Missing JWT_SECRET");
  return new TextEncoder().encode(s);
}

/** `nonce` es `Season.resultsPdfNonce`: la ruta lo borra al usarlo, y el link no sirve dos veces. */
export type PdfClaims = { seasonId: string; userId: string; nonce: string };

export async function signPdfToken({ seasonId, userId, nonce }: PdfClaims): Promise<string> {
  return new SignJWT({ seasonId, userId, nonce })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(secret());
}

export async function verifyPdfToken(token: string): Promise<PdfClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: AUDIENCE });
    const { seasonId, userId, nonce } = payload as Record<string, unknown>;
    return typeof seasonId === "string" && typeof userId === "string" && typeof nonce === "string" ? { seasonId, userId, nonce } : null;
  } catch {
    return null;
  }
}
