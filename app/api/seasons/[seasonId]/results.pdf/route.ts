import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { AuthError, requireGroupAdmin } from "@/src/server/auth/dal";
import { renderResultsPdf } from "@/src/server/seasons/pdf/document";
import { verifyPdfToken } from "@/src/server/seasons/pdf/token";
import { getResultsDocument, registerPdfDownload } from "@/src/server/seasons/results";

// PDF de resultados. El token lo da `requestResultsPdfAction`. Bajarlo cuenta como abrir los resultados: queda registrado acá, si el PDF salió.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "private, no-store" };
const USED = "El link ya se usó. Volvé a descargarlo desde la app.";
const refuse = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NO_STORE });

export async function GET(req: Request, { params }: { params: Promise<{ seasonId: string }> }) {
  const { seasonId } = await params;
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
  let pdf: Buffer;
  try {
    pdf = await renderResultsPdf(await getResultsDocument(seasonId));
  } catch (e) {
    console.error("[results.pdf]", seasonId, e);
    return refuse(500, "No se pudo armar el PDF. Probá de nuevo."); // no se abrió nada y el link sigue sirviendo
  }
  if (!(await registerPdfDownload(token))) return refuse(403, USED);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      ...NO_STORE,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="resultados.pdf"; filename*=UTF-8''${encodeURIComponent(`${s.name}.pdf`)}`,
    },
  });
}
