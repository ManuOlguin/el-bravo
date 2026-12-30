/** Qué dibujo lleva una notificación. Los emojis quedan solo para las reacciones. Puro. */
export type NotificationMark = { kind: "emoji"; emoji: string } | { kind: "flame" } | { kind: "clock" } | { kind: "up" } | { kind: "none" };

const FLAME = new Set(["weekly_goal_met", "streak_milestone", "week_last_day", "badge_level_up", "first_workout_of_week"]);
const CLOCK = new Set(["season_started", "season_days_left", "season_rules_changed", "season_closed_early", "season_results_pending", "season_results_published"]);
const UP = new Set(["rank_overtaken", "rival_close"]);

export function notificationMark(item: { type: string; icon: string }): NotificationMark {
  if (item.type === "reaction_received") return { kind: "emoji", emoji: item.icon };
  if (FLAME.has(item.type)) return { kind: "flame" };
  if (CLOCK.has(item.type)) return { kind: "clock" };
  if (UP.has(item.type)) return { kind: "up" };
  return { kind: "none" };
}

/** `member_joined` también lleva las invitaciones: se distinguen por el destino que arma `rules.ts`. */
export function isInvitation(item: { type: string; href: string }): boolean {
  return item.type === "member_joined" && item.href.startsWith("/groups/join");
}
