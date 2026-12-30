import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/src/server/http/cron-auth";
import { emitDueSeasonStarts, emitPendingResults, emitRecentlyPublishedSeasons } from "@/src/server/notifications/emit";
import { isDigestTime, sendPendingEmails, sendWeeklyDigests } from "@/src/server/notifications/email";
import { sendPendingPush } from "@/src/server/notifications/push";
import { emitSeasonDaysLeft, emitWeekLastDay } from "@/src/server/notifications/scheduled";

// Cron de notificaciones (D9), una vez por día (`vercel.json`). Correrlo de nuevo no duplica nada, pero no sirve
// cada hora: el último día de la semana y los días que quedan salen en la primera corrida del día de cada zona, que
// sería pasada la medianoche.
// - "Arrancó la temporada" para las que empiezan hoy en la zona de su grupo.
// - "Se publicaron los resultados" de las publicadas en los últimos 7 días (auto y manual).
// - El último día de tu semana (domingo en tu zona) y los días que quedan de la temporada.
// - Push pendientes (los que fallaron en el envío inmediato).
// - Emails pendientes según preferencias, y los lunes desde las 9:00 AR el resumen semanal.
// Vercel manda `Authorization: Bearer $CRON_SECRET` si la variable está definida.

export const dynamic = "force-dynamic";
export const maxDuration = 60; // los push y los mails van al final: que no se corte antes

async function step<T>(name: string, fn: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[cron notifications] ${name}`, e); // un paso roto no frena al resto
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const now = new Date();
  const seasonsStarted = await step("season_started", () => emitDueSeasonStarts(now));
  const seasonsPublished = await step("season_results_published", () => emitRecentlyPublishedSeasons(now));
  const weekLastDay = await step("week_last_day", () => emitWeekLastDay(now));
  const seasonDaysLeft = await step("season_days_left", () => emitSeasonDaysLeft(now));
  const resultsPending = await step("season_results_pending", () => emitPendingResults(now));
  const push = await step("push", () => sendPendingPush(now));
  const emails = await step("emails", () => sendPendingEmails(now));
  const digests = isDigestTime(now) ? await step("weekly_digest", () => sendWeeklyDigests(now)) : null;
  return NextResponse.json({ ok: true, seasonsStarted, seasonsPublished, weekLastDay, seasonDaysLeft, resultsPending, push, emails, digests });
}
