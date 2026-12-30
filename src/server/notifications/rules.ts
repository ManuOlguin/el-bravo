/**
 * Reglas PURAS de notificaciones (W2-3): qué emitir ante una actividad nueva y cómo se lee cada tipo.
 * Sin DB ni "server-only": se testean como funciones puras y `renderNotification` también sirve en el cliente.
 */
import type { NotificationType } from "@prisma/client";
import type { ActivityEffects } from "@/src/server/activities/effects";
import { rankName } from "@/src/features/badges/ranks";
import { formatDuration, formatLocalDate } from "@/src/lib/time";
import { emojiFromKey, isReactionEmoji } from "@/src/server/social/reaction-types";

export type GroupContext = {
  groupId: string;
  groupName: string;
  /** Miembros vigentes del grupo (puede incluir al actor; las reglas lo excluyen). */
  memberIds: string[];
  /** Semana local (zona del grupo) de la actividad. */
  weekKey: string;
  /** La semana de la actividad es la semana en curso (en la zona del grupo). */
  isCurrentWeek: boolean;
  /** La actividad agregó un día entrenado (el actor no tenía otra ese día local). */
  isNewDay: boolean;
  /** Días entrenados del actor en esa semana, contando la actividad nueva. */
  actorWorkoutsThisWeek: number;
  /** Cuántos otros miembros tienen al menos una actividad esa semana. */
  othersWithWorkoutThisWeek: number;
  /** La semana que se mide contra el objetivo: la de la temporada o, si el grupo no tiene, la personal del actor. */
  goalWeek: GoalWeek;
};

/** `before` y `done`: lo que sumaba la semana sin esta actividad y con ella. */
export type GoalWeek = { weekKey: string; goal: number; before: number; done: number };

export type SeasonContext = {
  seasonId: string;
  seasonName: string;
  groupId: string;
  /** Semana en curso en la zona del grupo (para limitar "te pasaron" a 1 por semana y par). */
  weekKey: string;
  /** Miembros vigentes de la temporada (puede incluir al actor). */
  memberIds: string[];
  /** Racha del actor después del recálculo (`SeasonStanding.currentStreak`). */
  actorStreak: number;
  /** Standings después del recálculo de los demás miembros (sus puntos no cambian con la actividad del actor). */
  others: { userId: string; points: number; rank: number }[];
};

export type RuleContext = {
  actor: { id: string; name: string | null };
  groups: GroupContext[];
  seasons: SeasonContext[];
  effects: ActivityEffects; // ScoringEffect[] incluye rankBefore/After y totalBefore/After por temporada
  isNewActivity: boolean;
  /** Seguidores del actor (para `badge_level_up`). */
  followerIds: string[];
  /** Amigos (seguimiento mutuo) del actor que no comparten ningún grupo con él (para `friend_workout`). */
  friendIdsOutsideGroups: string[];
  activity: { categoryName: string | null; durationMinutes: number };
  /** Ventana de 2 h (ver `pushWindowKey`) para el throttle de `friend_workout`. */
  windowKey: string;
};

export type PlannedNotification = {
  recipientIds: string[];
  type: NotificationType;
  actorId: string;
  groupId?: string;
  seasonId?: string;
  activityId?: string;
  data: Record<string, unknown>;
  dedupe: (recipientId: string) => string;
};

/** Ventana de 2 h (UTC) para el throttle de `friend_workout`: "YYYY-MM-DDTHH" con HH par. */
export function pushWindowKey(now: Date): string {
  const iso = now.toISOString();
  const hour = Number(iso.slice(11, 13));
  return `${iso.slice(0, 11)}${String(hour - (hour % 2)).padStart(2, "0")}`;
}

export const STREAK_MILESTONES = [3, 5, 10] as const;

const others = (ids: string[], actorId: string) => [...new Set(ids)].filter((id) => id !== actorId);

export function planActivityNotifications(ctx: RuleContext, activityId: string): PlannedNotification[] {
  if (!ctx.isNewActivity) return [];
  const actorId = ctx.actor.id;
  const out: PlannedNotification[] = [];
  const push = (p: PlannedNotification) => {
    if (p.recipientIds.length) out.push(p);
  };

  for (const g of ctx.groups) {
    const recipients = others(g.memberIds, actorId);
    if (g.isCurrentWeek && g.isNewDay && g.actorWorkoutsThisWeek === 1 && g.othersWithWorkoutThisWeek === 0) {
      push({
        recipientIds: recipients,
        type: "first_workout_of_week",
        actorId,
        groupId: g.groupId,
        activityId,
        data: { groupName: g.groupName, weekKey: g.weekKey },
        dedupe: (r) => `first_week:${g.groupId}:${g.weekKey}:${r}`,
      });
    }
    const { weekKey, goal, before, done } = g.goalWeek;
    if (goal > 0 && before < goal && done >= goal) {
      push({
        recipientIds: recipients,
        type: "weekly_goal_met",
        actorId,
        groupId: g.groupId,
        activityId,
        data: { groupName: g.groupName, weekKey, goal },
        dedupe: (r) => `goal:${g.groupId}:${weekKey}:${actorId}:${r}`,
      });
    }
  }

  for (const s of ctx.seasons) {
    const recipients = others(s.memberIds, actorId);
    const data = { seasonName: s.seasonName };
    if ((STREAK_MILESTONES as readonly number[]).includes(s.actorStreak)) {
      const n = s.actorStreak;
      push({
        recipientIds: recipients,
        type: "streak_milestone",
        actorId,
        groupId: s.groupId,
        seasonId: s.seasonId,
        activityId,
        data: { ...data, n },
        dedupe: (r) => `streak:${s.seasonId}:${actorId}:${n}:${r}`,
      });
    }
    const eff = ctx.effects.scoring.find((e) => e.seasonId === s.seasonId);
    if (eff) {
      // Fue pasado: estaba adelante del actor (más puntos que los que tenía antes) y ahora quedó atrás.
      const overtaken = s.others
        .filter((o) => o.userId !== actorId && recipients.includes(o.userId))
        .filter((o) => o.points > eff.totalBefore && o.rank > eff.rankAfter)
        .map((o) => o.userId);
      push({
        recipientIds: overtaken,
        type: "rank_overtaken",
        actorId,
        groupId: s.groupId,
        seasonId: s.seasonId,
        activityId,
        data: { ...data, rankAfter: eff.rankAfter },
        dedupe: (r) => `overtaken:${s.seasonId}:${actorId}:${r}:${s.weekKey}`,
      });
    }
  }

  for (const b of ctx.effects.badges) {
    if (b.levelAfter <= b.levelBefore) continue;
    push({
      recipientIds: [...new Set([actorId, ...ctx.followerIds])],
      type: "badge_level_up",
      actorId,
      activityId,
      data: { code: b.code, badgeName: b.name, iconKey: b.iconKey, level: b.levelAfter },
      dedupe: (r) => `badge:${actorId}:${b.code}:${b.levelAfter}:${r}`,
    });
  }

  const friends = others(ctx.friendIdsOutsideGroups, actorId);
  push({
    recipientIds: friends,
    type: "friend_workout",
    actorId,
    activityId,
    data: { categoryName: ctx.activity.categoryName, durationMinutes: ctx.activity.durationMinutes },
    // Throttle: como máximo 1 cada ventana de 2 h por par actor-destinatario.
    dedupe: (r) => `friend_workout:${actorId}:${r}:${ctx.windowKey}`,
  });

  return out;
}

// --- Presentación ---

export type RenderedNotification = {
  title: string;
  body?: string;
  href: string;
  icon: string;
  /** Fragmentos del título que la UI resalta en negrita (nombres). */
  emphasis: string[];
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Solo rutas internas ("/algo", no "//host" ni "https://…"). */
function internalHref(v: unknown): string | null {
  const s = str(v);
  return s && s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : null;
}

function reactionEmoji(v: unknown): string {
  const s = str(v);
  if (!s) return "💪";
  return emojiFromKey(s) ?? (isReactionEmoji(s) ? s : "💪");
}

/**
 * Texto es-AR de una notificación. `data` es el JSON guardado más los campos de la fila
 * (`actorId`, `groupId`, `seasonId`, `activityId`) y los nombres actuales (`actorName`, `groupName`, `seasonName`).
 */
export function renderNotification(type: NotificationType, data: Record<string, unknown>, viewerId: string): RenderedNotification {
  const actor = str(data.actorName) ?? "Alguien";
  const actorId = str(data.actorId);
  const group = str(data.groupName) ?? "tu grupo";
  const season = str(data.seasonName) ?? "la temporada";
  const groupId = str(data.groupId);
  const seasonId = str(data.seasonId);
  const activityId = str(data.activityId);

  const groupHref = groupId ? `/group/${groupId}` : "/groups";
  const seasonHref = groupId && seasonId ? `/group/${groupId}/season/${seasonId}` : groupHref;
  const profileHref = actorId ? (actorId === viewerId ? "/profile" : `/u/${actorId}`) : "/home";
  const activityHref = activityId ? `/workout/${activityId}` : "/home";

  switch (type) {
    case "first_workout_of_week":
      return { icon: "🔥", title: `${actor} fue el primero en arrancar la semana en ${group}`, href: groupHref, emphasis: [actor, group] };
    case "weekly_goal_met":
      return { icon: "✅", title: `${actor} cumplió su objetivo semanal`, body: group, href: groupHref, emphasis: [actor] };
    case "streak_milestone": {
      const n = num(data.n) ?? 0;
      return { icon: "⚡", title: `${actor} lleva ${n} semanas seguidas`, body: season, href: seasonHref, emphasis: [actor] };
    }
    case "rank_overtaken":
      return { icon: "📉", title: `${actor} te pasó en ${season}. ¡A entrenar!`, href: seasonHref, emphasis: [actor, season] };
    case "badge_level_up": {
      const badge = str(data.badgeName) ?? "una insignia";
      const level = num(data.level) ?? 0;
      const rank = level > 0 ? rankName(level) : null;
      const up = rank ? `a ${rank} en ${badge}` : `de rango en ${badge}`;
      const self = actorId === viewerId;
      return {
        icon: "🏅",
        title: self ? `Subiste ${up}` : `${actor} subió ${up}`,
        href: profileHref,
        emphasis: [...(self ? [] : [actor]), ...(rank ? [rank] : []), badge],
      };
    }
    case "season_started":
      return { icon: "🚀", title: `Arrancó ${season} en ${group}`, body: "¡Que empiece la competencia!", href: seasonHref, emphasis: [season] };
    case "season_results_published":
      return { icon: "🏆", title: `Se publicaron los resultados de ${season}`, href: seasonHref, emphasis: [season] };
    case "new_follower":
      return { icon: "👋", title: `${actor} empezó a seguirte`, href: profileHref, emphasis: [actor] };
    case "member_joined":
      if (data.kind === "invite") {
        return { icon: "✉️", title: `${actor} te invitó a ${group}`, href: internalHref(data.href) ?? groupHref, emphasis: [actor, group] };
      }
      return { icon: "🙌", title: `${actor} se unió a ${group}`, href: groupHref, emphasis: [actor, group] };
    case "friend_workout": {
      const minutes = num(data.durationMinutes);
      const body = [str(data.categoryName), minutes ? formatDuration(minutes) : null].filter(Boolean).join(" · ");
      return { icon: "🏋️", title: `${actor} entrenó`, ...(body ? { body } : {}), href: activityHref, emphasis: [actor] };
    }
    case "reaction_received": {
      const emoji = reactionEmoji(data.emoji);
      const more = num(data.othersCount) ?? 0;
      if (more > 0) {
        return { icon: emoji, title: `${actor} y ${more} más reaccionaron a tu entrenamiento`, href: activityHref, emphasis: [actor] };
      }
      return { icon: emoji, title: `${actor} reaccionó ${emoji} a tu entrenamiento`, href: activityHref, emphasis: [actor] };
    }
    case "exercise_promoted": {
      const mine = str(data.exerciseName) ?? "tu ejercicio";
      const official = str(data.catalogName) ?? mine;
      const body = "Tus rutinas y tu historial ya lo usan.";
      if (data.kind === "alias") {
        return { icon: "📚", title: `Tu ejercicio «${mine}» ahora es «${official}» del catálogo`, body, href: "/routines", emphasis: [mine, official] };
      }
      return {
        icon: "📚",
        title: `Tu ejercicio «${mine}» ahora es parte del catálogo`,
        body: official !== mine ? `Se llama «${official}». ${body}` : body,
        href: "/routines",
        emphasis: [mine],
      };
    }
    // Los comentarios dicen qué `data` guarda quien emite, además de los nombres que suma `notify`.
    // season_rules_changed: { reason: "rules" | "dates" | "timezone" }, { kind: "member_disqualified", name } o { kind: "reopened" }
    case "season_rules_changed": {
      if (data.kind === "member_disqualified") {
        const name = str(data.name) ?? "una persona";
        return { icon: "🛠️", title: `${actor} anuló los puntos de ${name} en ${season}`, href: seasonHref, emphasis: [actor, name, season] };
      }
      if (data.kind === "reopened") {
        return { icon: "🛠️", title: `${actor} reabrió ${season}`, body: "Los puntos se recalcularon y falta entregar los premios de nuevo.", href: seasonHref, emphasis: [actor, season] };
      }
      if (data.kind === "member_restored") {
        // Fuera del grupo no puede abrir la temporada.
        const href = data.outside === true ? "/groups" : seasonHref;
        return { icon: "🛠️", title: `${actor} te devolvió los puntos en ${season}`, href, emphasis: [actor, season] };
      }
      const body = "Los puntos se recalcularon.";
      if (data.reason === "timezone") {
        return { icon: "🛠️", title: `${actor} cambió la zona horaria de ${group}`, body, href: groupHref, emphasis: [actor, group] };
      }
      const what = data.reason === "dates" ? "fechas" : "reglas";
      return { icon: "🛠️", title: `${actor} cambió las ${what} de ${season}`, body, href: seasonHref, emphasis: [actor, season] };
    }
    case "season_closed_early": // sin datos propios: vale para cerrar antes y para adelantar la fecha
      return { icon: "🏁", title: `${actor} adelantó el final de ${season}`, href: seasonHref, emphasis: [actor, season] };
    // group_owner_changed: { newOwnerId, newOwnerName }
    case "group_owner_changed": {
      if (str(data.newOwnerId) === viewerId) return { icon: "🔑", title: `${group} ahora es tuyo`, href: groupHref, emphasis: [group] };
      const owner = str(data.newOwnerName) ?? "otra persona";
      return { icon: "🔑", title: `${group} ahora es de ${owner}`, href: groupHref, emphasis: [group, owner] };
    }
    // season_results_pending: { kind: "auto_publish", publishesOn: "YYYY-MM-DD" } o { kind: "reminder" }
    case "season_results_pending": {
      const publishesOn = str(data.publishesOn);
      if (data.kind === "auto_publish" && publishesOn && /^\d{4}-\d{2}-\d{2}$/.test(publishesOn)) {
        return {
          icon: "🏆",
          title: `Los resultados de ${season} se publican solos`,
          body: `El ${formatLocalDate(publishesOn)}, si no los entregás antes.`,
          href: seasonHref,
          emphasis: [season],
        };
      }
      return { icon: "🏆", title: `Falta entregar los resultados de ${season}`, href: seasonHref, emphasis: [season] };
    }
    case "week_last_day":
      return { icon: "⏰", title: "Hoy es el último día para cumplir tu semana", href: "/home", emphasis: ["último día"] };
    // season_days_left: { days } (0 = termina hoy)
    case "season_days_left": {
      const days = num(data.days) ?? 0;
      const title = days <= 0 ? `Hoy es el último día de ${season}` : days === 1 ? `Queda 1 día de ${season}` : `Quedan ${days} días de ${season}`;
      return { icon: "⏳", title, href: groupHref, emphasis: [season] };
    }
    // rival_close: { points }
    case "rival_close": {
      const points = num(data.points) ?? 0;
      const title = points <= 0 ? `${actor} te empató en ${season}` : `${actor} quedó a ${points === 1 ? "1 punto tuyo" : `${points} puntos tuyos`}`;
      return { icon: "👀", title, ...(points > 0 ? { body: season } : {}), href: seasonHref, emphasis: [actor] };
    }
    case "weekly_digest":
      return { icon: "📬", title: "Tu resumen semanal", href: "/home", emphasis: [] };
  }
}
