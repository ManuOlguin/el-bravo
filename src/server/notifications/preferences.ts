/**
 * Preferencias de notificación por tipo y canal. Las filas de `NotificationPreference` existen solo
 * si el usuario cambió algo: lo que falta toma los defaults de acá (D9).
 */
import type { NotificationType } from "@prisma/client";
import { prisma } from "@/src/lib/db";

export type Channel = "inApp" | "email" | "push";
export type ChannelPrefs = Record<Channel, boolean>;

/** Tipos que el usuario puede configurar, en el orden de la pantalla de ajustes. */
export const CONFIGURABLE_TYPES = [
  "first_workout_of_week",
  "weekly_goal_met",
  "streak_milestone",
  "rank_overtaken",
  "badge_level_up",
  "season_started",
  "season_results_published",
  "new_follower",
  "member_joined",
  "friend_workout",
  "reaction_received",
  "season_rules_changed",
  "season_closed_early",
  "group_owner_changed",
  "season_results_pending",
  "week_last_day",
  "season_days_left",
  "rival_close",
] as const satisfies readonly NotificationType[];
export type ConfigurableType = (typeof CONFIGURABLE_TYPES)[number];

export const TYPE_LABELS: Record<ConfigurableType, { label: string; description: string }> = {
  first_workout_of_week: { label: "Arranque de semana", description: "Alguien de tu grupo fue el primero en entrenar" },
  weekly_goal_met: { label: "Objetivo semanal", description: "Alguien de tu grupo cumplió su semana" },
  streak_milestone: { label: "Rachas", description: "Alguien llegó a 3, 5 o 10 semanas seguidas" },
  rank_overtaken: { label: "Te pasaron en el ranking", description: "Alguien te superó en una temporada" },
  badge_level_up: { label: "Insignias", description: "Vos o alguien que seguís subió de nivel" },
  season_started: { label: "Temporada nueva", description: "Arrancó una temporada en tu grupo" },
  season_results_published: { label: "Resultados", description: "Se publicaron los resultados de una temporada" },
  new_follower: { label: "Seguidores", description: "Alguien empezó a seguirte" },
  member_joined: { label: "Grupos", description: "Alguien se unió a tu grupo o te invitó a uno" },
  friend_workout: { label: "Amigos que entrenan", description: "Un amigo fuera de tus grupos registró un entrenamiento" },
  reaction_received: { label: "Reacciones", description: "Alguien reaccionó a tu entrenamiento" },
  season_rules_changed: { label: "Cambios en la temporada", description: "Un admin cambió las reglas, las fechas o anuló puntos" },
  season_closed_early: { label: "Cierre anticipado", description: "Un admin cerró la temporada antes o adelantó el final" },
  group_owner_changed: { label: "Dueño del grupo", description: "Tu grupo pasó a otra persona" },
  season_results_pending: { label: "Resultados por entregar", description: "Falta entregar los resultados de una temporada que administrás" },
  week_last_day: { label: "Último día de tu semana", description: "Te falta poco para cumplir y la semana termina hoy" },
  season_days_left: { label: "Final de temporada", description: "Quedan pocos días de una temporada" },
  rival_close: { label: "Te vienen alcanzando", description: "Alguien quedó a pocos puntos tuyos" },
};

/** Email instantáneo activado por defecto solo para estos tipos (D9, ajustable). */
const EMAIL_ON_BY_DEFAULT = new Set<NotificationType>(["season_results_published", "new_follower"]);

/** Las dos que más ruido hacen nacen apagadas (N1). */
const OFF_BY_DEFAULT = new Set<NotificationType>(["first_workout_of_week", "streak_milestone"]);

export function defaultPrefs(type: NotificationType): ChannelPrefs {
  // weekly_digest: el canal "email" es el interruptor del resumen semanal (activo por defecto).
  if (type === "weekly_digest") return { inApp: false, email: true, push: false };
  if (OFF_BY_DEFAULT.has(type)) return { inApp: false, email: false, push: false };
  return { inApp: true, email: EMAIL_ON_BY_DEFAULT.has(type), push: true };
}

/** Preferencias efectivas de varios usuarios para varios tipos (una query). */
export async function loadPrefs(
  userIds: string[],
  types: NotificationType[]
): Promise<(userId: string, type: NotificationType) => ChannelPrefs> {
  const rows =
    userIds.length && types.length
      ? await prisma.notificationPreference.findMany({ where: { userId: { in: userIds }, type: { in: types } } })
      : [];
  const map = new Map(rows.map((r) => [`${r.userId}:${r.type}`, { inApp: r.inApp, email: r.email, push: r.push }]));
  return (userId, type) => map.get(`${userId}:${type}`) ?? defaultPrefs(type);
}

export type PreferenceRow = { type: ConfigurableType; label: string; description: string } & ChannelPrefs;

/** Preferencias efectivas de un usuario para la pantalla de ajustes + el interruptor del resumen semanal. */
export async function getUserPreferences(userId: string): Promise<{ rows: PreferenceRow[]; weeklyDigest: boolean }> {
  const prefs = await loadPrefs([userId], [...CONFIGURABLE_TYPES, "weekly_digest"]);
  return {
    rows: CONFIGURABLE_TYPES.map((type) => ({ type, ...TYPE_LABELS[type], ...prefs(userId, type) })),
    weeklyDigest: prefs(userId, "weekly_digest").email,
  };
}

/**
 * Cambia un canal; los otros conservan su valor. La primera vez que alguien prende "En la app" una
 * que nació apagada, se prende también el teléfono: si no, quedaría prendida a medias sin avisar.
 */
export async function setPreference(userId: string, type: NotificationType, channel: Channel, value: boolean): Promise<ChannelPrefs> {
  const saved = await prisma.notificationPreference.findUnique({
    where: { userId_type: { userId, type } },
    select: { inApp: true, email: true, push: true },
  });
  const current = saved ?? defaultPrefs(type);
  const firstTurnOn = !saved && channel === "inApp" && value && !current.inApp;
  const next: ChannelPrefs = { ...current, [channel]: value, ...(firstTurnOn ? { push: true } : {}) };
  await prisma.notificationPreference.upsert({
    where: { userId_type: { userId, type } },
    create: { userId, type, ...next },
    update: { [channel]: value },
  });
  return next;
}
