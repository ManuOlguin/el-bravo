import type { NotificationType } from "@prisma/client";

/**
 * Qué hace el borrado de cuenta con cada cosa que cuelga de `User` (R8). `schema-coverage.test.ts` recorre el
 * schema y falla si aparece una relación, una columna de `User` o un id suelto que no esté acá.
 * Agregar una línea obliga a decidir y a escribir el paso que la cumple.
 */
export type Fate =
  /** La fila se borra. */
  | "delete"
  /** La fila queda, sin el vínculo con la persona. */
  | "unlink"
  /** La fila queda como está, atada a la cuenta vacía. */
  | "keep";

/** Toda relación que apunta a `User`, como `Modelo.campo`. */
export const USER_RELATIONS: Record<string, Fate> = {
  // identity.ts, wipeRelations
  "Device.user": "delete",
  "Follow.follower": "delete",
  "Follow.following": "delete",
  "PasswordResetToken.user": "delete",
  "UserBadge.user": "delete",
  "Notification.recipient": "delete",
  "Notification.actor": "delete",
  "NotificationPreference.user": "delete",
  "UserWeeklyGoal.user": "delete",
  "Group.owner": "unlink", // solo grupos sin nadie: un dueño con gente no puede borrar su cuenta
  // content.ts
  "Reaction.user": "delete",
  "Activity.user": "delete",
  "Routine.user": "delete",
  "Exercise.createdBy": "delete", // si alguien más lo usa, queda atado a la cuenta vacía
  "ProblemReport.user": "unlink",
  // Resultados y membresías: se conservan
  "GroupMember.user": "keep", // con `leftAt`
  "SeasonMember.user": "keep",
  "SeasonStanding.user": "keep",
  "SeasonAwardWinner.user": "keep",
  "ScoreEntry.user": "keep", // sin `activityId`
};

/** Columnas con el id de una persona y sin clave foránea. Quedan apuntando a la cuenta vacía. */
export const LOOSE_USER_IDS = [
  "Group.createdBy",
  "GroupMember.respondedBy",
  "Season.createdBy",
  "Season.resultsOpenedById",
  "SeasonMember.disqualifiedById",
] as const;

/**
 * Dónde nombra cada notificación a una persona. `actor`: solo quien la causó, y se borra con su cuenta. `data`: también a
 * otra, con su nombre guardado adentro, y `namedIn` (identity.ts) la tiene que encontrar. `none`: a nadie.
 */
export const NOTIFICATION_NAMES: Record<NotificationType, "actor" | "data" | "none"> = {
  first_workout_of_week: "actor",
  weekly_goal_met: "actor",
  streak_milestone: "actor",
  badge_level_up: "actor",
  rank_overtaken: "actor",
  season_started: "none",
  season_results_published: "none",
  new_follower: "actor",
  member_joined: "actor",
  weekly_digest: "none",
  friend_workout: "actor",
  reaction_received: "actor",
  exercise_promoted: "none",
  season_rules_changed: "data", // "anuló los puntos de…"
  season_closed_early: "actor",
  group_owner_changed: "data", // "ahora es de…"
  season_results_pending: "none",
  week_last_day: "none",
  season_days_left: "none",
  rival_close: "actor",
};

/** Columnas propias de `User`. `closeAccount` vacía o repone las primeras; las otras no dicen quién era. */
export const USER_COLUMNS_CLEARED = [
  "email",
  "passwordHash",
  "name",
  "photoUrl",
  "bio",
  "weeklyGoal",
  "timezone",
  "timezoneSource",
  "tokenVersion",
  "emailVerifiedAt",
  "isActive",
  "deletedAt",
] as const;
export const USER_COLUMNS_KEPT = ["id", "createdAt", "updatedAt"] as const;
