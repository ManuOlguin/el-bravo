import { NextResponse } from "next/server";
import { resumeDeletedAccounts } from "@/src/server/account/delete";
import { awardRecentSeasonBadges } from "@/src/server/badges/award";
import { isAuthorizedCron } from "@/src/server/http/cron-auth";
import { finalizeDueSeasons, publishUntouchedSeasons } from "@/src/server/seasons/lifecycle";

// Cron diario (D3): cierra las temporadas que ya terminaron en la zona de su grupo, y publica las que ningún admin tocó en 7 días.
// Después carga las insignias de las temporadas recién publicadas y termina las cuentas borradas a medias.
// Vercel manda `Authorization: Bearer $CRON_SECRET` si la variable está definida (W3 agrega el schedule en vercel.json).

export const maxDuration = 300; // borrar los archivos de una cuenta puede tardar

export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const finalized = await finalizeDueSeasons();
  const published = await publishUntouchedSeasons();
  const badges = await awardRecentSeasonBadges().catch((e) => {
    console.error("[cron seasons] insignias", e);
    return null;
  });
  // Termina las cuentas borradas a las que les quedó algo. Va al final: si falla, lo demás ya está hecho.
  const accounts = await resumeDeletedAccounts().catch((e) => {
    console.error("[cron seasons] cuentas borradas", e);
    return null;
  });
  return NextResponse.json({ ok: true, finalized, published, badges, accounts });
}
