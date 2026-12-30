import { downloadResults } from "@/src/server/seasons/download";
import { getResultsExport } from "@/src/server/seasons/results";

// Los mismos resultados que el PDF, como datos. Con las mismas reglas: `downloadResults`.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: Request, { params }: { params: Promise<{ seasonId: string }> }) {
  return downloadResults(req, (await params).seasonId, {
    extension: "json",
    contentType: "application/json; charset=utf-8",
    failed: "No se pudieron armar los datos. Probá de nuevo.",
    build: async (id) => new TextEncoder().encode(`${JSON.stringify(await getResultsExport(id), null, 2)}\n`),
  });
}
