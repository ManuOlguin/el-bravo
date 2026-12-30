import { downloadResults } from "@/src/server/seasons/download";
import { renderResultsPdf } from "@/src/server/seasons/pdf/document";
import { getResultsDocument } from "@/src/server/seasons/results";

// PDF de resultados. Permisos, link de un solo uso y registro: `downloadResults`.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: Request, { params }: { params: Promise<{ seasonId: string }> }) {
  return downloadResults(req, (await params).seasonId, {
    extension: "pdf",
    contentType: "application/pdf",
    failed: "No se pudo armar el PDF. Probá de nuevo.",
    build: async (id) => new Uint8Array(await renderResultsPdf(await getResultsDocument(id))),
  });
}
