/** Las notificaciones de Ajustes, agrupadas. Un tipo que nadie ubicó cae en la última familia: nunca desaparece. */
import type { PreferenceRow } from "@/src/server/notifications/preferences";

const FAMILIES: { title: string; types: string[] }[] = [
  { title: "Tus amigos", types: ["friend_workout", "reaction_received", "new_follower"] },
  {
    title: "Tu grupo y la temporada",
    types: [
      "first_workout_of_week",
      "weekly_goal_met",
      "streak_milestone",
      "season_started",
      "season_days_left",
      "season_rules_changed",
      "season_closed_early",
      "season_results_pending",
      "season_results_published",
      "group_owner_changed",
      "member_joined",
    ],
  },
  { title: "Para vos", types: ["rank_overtaken", "rival_close", "week_last_day", "badge_level_up"] },
];

export type PreferenceFamily<R> = { title: string; rows: R[] };

export function notificationFamilies<R extends { type: string }>(rows: R[]): PreferenceFamily<R>[] {
  const known = new Set(FAMILIES.flatMap((f) => f.types));
  const byType = new Map(rows.map((r) => [r.type, r]));
  return FAMILIES.map((f, i) => ({
    title: f.title,
    rows: [
      ...f.types.flatMap((t) => byType.get(t) ?? []),
      ...(i === FAMILIES.length - 1 ? rows.filter((r) => !known.has(r.type)) : []),
    ],
  })).filter((f) => f.rows.length > 0);
}

/** Con "En la app" apagado la notificación no se crea (`notify.ts`): los otros canales se ven apagados y conservan lo guardado. */
export function shownChannels(row: Pick<PreferenceRow, "inApp" | "push" | "email">) {
  return { inApp: row.inApp, push: row.inApp && row.push, email: row.inApp && row.email };
}

/** Lo que se avisa al guardar el resumen: con el mail apagado no se promete mandarlo. */
export function digestSaved(on: boolean, emailEnabled: boolean): string {
  if (!emailEnabled) return on ? "Guardado. Te llega cuando activemos los mails." : "Guardado. No te lo vamos a mandar.";
  return on ? "Te mandamos el resumen los lunes" : "No te mandamos más el resumen";
}
