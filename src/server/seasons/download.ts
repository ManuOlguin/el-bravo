import "server-only";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { AuthError, requireGroupAdmin } from "@/src/server/auth/dal";
import { verifyPdfToken } from "./pdf/token";
import { registerPdfDownload } from "./results";

const NO_STORE = { "Cache-Control": "private, no-store" };
const USED = "El link ya se usó. Volvé a descargarlo desde la app.";
const refuse = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NO_STORE });

/** Cada archivo de resultados: cómo se arma y cómo se llama. */
export type ResultsFile = { extension: "pdf" | "json"; contentType: string; failed: string; build(seasonId: string): Promise<Uint8Array<ArrayBuffer>> };

/**
 * Entrega un archivo de resultados. El token lo da `requestResultsPdfAction`. Bajar cualquiera cuenta como abrir los resultados: queda
 * registrado acá, si el archivo salió.
 */
export async function downloadResults(req: Request, seasonId: string, file: ResultsFile): Promise<NextResponse> {
  const token = await verifyPdfToken(new URL(req.url).searchParams.get("token") ?? "");
  if (!token || token.seasonId !== seasonId) return refuse(403, "El link venció. Volvé a descargarlo desde la app.");
  const s = await prisma.season.findUnique({ where: { id: seasonId }, select: { name: true, groupId: true, finalizedAt: true, resultsPdfNonce: true } });
  if (!s?.finalizedAt) return refuse(404, "No encontramos lo que buscabas.");
  try {
    const user = await requireGroupAdmin(s.groupId);
    if (user.id !== token.userId) return refuse(403, "No tenés permiso para hacer esto.");
  } catch (e) {
    if (e instanceof AuthError) return refuse(403, "No tenés permiso para hacer esto.");
    throw e;
  }
  // Después de comprobar a la persona: un intento ajeno no le quita el link a quien lo pidió.
  if (s.resultsPdfNonce !== token.nonce) return refuse(403, USED);
  let body: Uint8Array<ArrayBuffer>;
  try {
    body = await file.build(seasonId);
  } catch (e) {
    console.error(`[results.${file.extension}]`, seasonId, e);
    return refuse(500, file.failed); // no se abrió nada y el link sigue sirviendo
  }
  if (!(await registerPdfDownload(token))) return refuse(403, USED);
  return new NextResponse(body, {
    headers: {
      ...NO_STORE,
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="resultados.${file.extension}"; filename*=UTF-8''${encodeURIComponent(`${s.name}.${file.extension}`)}`,
    },
  });
}
