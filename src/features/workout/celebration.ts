/**
 * Secuencia de festejo post-entrenamiento (estilo "terminaste la lección"): funciones puras que deciden
 * qué pantallas mostrar y en qué orden, a partir de los efectos del guardado. Sin I/O.
 */
import { formatDuration } from "@/src/lib/time";
import type { ScoringEffect } from "@/src/server/scoring/types";
import type { BadgeChange } from "@/src/server/badges/types";
import type { WeekReward, WorkoutPoints } from "./points-breakdown";
import type { Celebration, MaskedPlace, MiniStanding, NewRecord, SeasonStandingWindow } from "./types";

export type CompleteNotice = { title: string; text: string };

export type SeasonReward = WeekReward & { seasonId: string; seasonName: string };

export type CelebrationStep =
  | { kind: "complete"; workoutNumber: number | null; notice: CompleteNotice | null }
  | { kind: "points"; total: number; seasons: { effect: ScoringEffect; rows: WorkoutPoints["rows"] }[] }
  | { kind: "season"; seasons: { effect: ScoringEffect; standings: SeasonStandingWindow }[] }
  /** `week` es `null` si el entrenamiento es de una semana anterior. `rewards`: lo que dio cumplirla, por temporada. */
  | { kind: "week"; week: Celebration["week"]; rewards: SeasonReward[] }
  /** `records` son los que entran en la lista; `total`, todos los que hubo. */
  | { kind: "records"; records: NewRecord[]; total: number }
  | { kind: "badges"; changes: BadgeChange[] }
  | { kind: "badgeProgress"; changes: BadgeChange[] };

/** Un paso por clase de cosa: nunca hay más que estos. */
export const MAX_STEPS = 7;
export const MAX_RECORDS = 3;

export const recordsTitle = (total: number) => (total === 1 ? "¡Récord nuevo!" : `¡${total} récords nuevos!`);
/** Lo que no entró en la lista. `null` si están todos. */
export const moreRecords = (total: number, shown: number) => (total > shown ? `y ${total - shown} más` : null);
export const MAX_PROGRESSED_BADGES = 3;

/**
 * Lo que subió tu total en la temporada, para el paso de la tabla. No es el número del entrenamiento (`activityPoints`):
 * incluye la semana y las rachas y, si el día ya tenía otra actividad, los puntos del día se reparten por orden de inicio.
 */
export const pointsGained = (e: ScoringEffect) => Math.max(0, e.totalAfter - e.totalBefore);

/** Primer nombre para mensajes cortos ("Pasaste a Beto"). */
export function firstName(name: string | null): string {
  return name?.trim().split(/\s+/)[0] || "alguien";
}

/** El primer nombre de alguien de la tabla. Una cuenta eliminada se nombra entera. */
export const rowName = (r: Pick<MiniStanding, "who" | "hasProfile">) => (r.hasProfile ? firstName(r.who.name) : r.who.name);

/** Lo que hay que aclarar en la primera pantalla: ya estaba guardado, no sumó o se juntó con otro del mismo día. */
export function completeNotice(scoring: ScoringEffect[], c: Celebration | null, replayed: boolean, updated = false): CompleteNotice | null {
  if (replayed) return { title: "Ya estaba guardado", text: updated ? "Quedó con lo último que cargaste." : "No se duplicó." };
  if (scoring.length === 0) return { title: "No suma en ninguna temporada", text: "Cuenta para tus stats y para tu semana." };
  const gained = scoring.reduce((n, e) => n + pointsGained(e), 0);
  const own = scoring.reduce((n, e) => n + e.activityPoints, 0);
  const p = c?.points.find((x) => scoring.some((e) => e.seasonId === x.seasonId));
  if (!p) return null;
  if (gained > 0) {
    if (!p.sharedDay || p.dayMinutes === null) return null;
    // Si empezó antes que otro del mismo día, los puntos del día se reparten de nuevo: ahí no se dice cuánto agregó.
    const added = gained - rewardsOf(scoring, c).reduce((n, r) => n + r.points + r.bonus, 0) === own;
    const day = c?.today ? "hoy" : "ese día";
    return {
      title: added ? `Sumó ${own} a lo de ${day}` : `Se juntó con lo de ${day}`,
      text: `Los minutos del día se juntan: ${formatDuration(p.dayMinutes)} en total.`,
    };
  }
  if (p.dayMinutes === null) return { title: `Esta actividad no cuenta en ${p.seasonName}`, text: "Queda en tu historial." };
  if (p.dayMinutes < p.minDailyMinutes) {
    return {
      title: `El día todavía no llega a ${p.minDailyMinutes} minutos`,
      text: `Van ${formatDuration(p.dayMinutes)}. Con ${p.minDailyMinutes - p.dayMinutes} más, suma.`,
    };
  }
  return { title: `${c?.today ? "Hoy" : "Ese día"} ya habías llegado al tope del día`, text: own > 0 ? "Tu total no cambia. Queda en tu historial." : "Suma 0 puntos. Queda en tu historial." };
}

/** La semana y los bonos que este entrenamiento consiguió de verdad: si tu total no subió por ellos, ya los tenías. */
export function rewardsOf(scoring: ScoringEffect[], c: Celebration | null): SeasonReward[] {
  return scoring.flatMap((e) => {
    const p = c?.points.find((x) => x.seasonId === e.seasonId);
    const worth = p?.week ? p.week.points + p.week.bonus : 0;
    return p?.week && worth > 0 && pointsGained(e) >= worth ? [{ seasonId: e.seasonId, seasonName: e.seasonName, ...p.week }] : [];
  });
}

/**
 * Una pantalla por cada cosa que cambió, en este orden: completo, puntos, temporada, semana, récords, insignias que
 * subieron (todas juntas) e insignias que avanzaron. Lo que no pasó no tiene pantalla.
 */
export function buildCelebrationSteps(scoring: ScoringEffect[], badges: BadgeChange[], c: Celebration | null, replayed = false, updated = false): CelebrationStep[] {
  const steps: CelebrationStep[] = [{ kind: "complete", workoutNumber: c?.workoutNumber ?? null, notice: completeNotice(scoring, c, replayed, updated) }];
  if (replayed) return steps;

  const scored = scoring.filter((e) => pointsGained(e) > 0);
  if (scored.length > 0) {
    const own = scored.filter((e) => e.activityPoints > 0);
    if (own.length > 0) {
      steps.push({
        kind: "points",
        total: own.reduce((n, e) => n + e.activityPoints, 0),
        seasons: own.map((effect) => {
          const p = c?.points.find((x) => x.seasonId === effect.seasonId);
          // Si el desglose no da el número, no se muestra: uno solo es mejor que dos que no cierran.
          return { effect, rows: p && p.total === effect.activityPoints ? p.rows : [] };
        }),
      });
    }
    const seasons = scored.flatMap((effect) => {
      const standings = c?.standings.find((s) => s.seasonId === effect.seasonId);
      return standings && (standings.rows.length > 0 || standings.place) ? [{ effect, standings }] : [];
    });
    if (seasons.length > 0) steps.push({ kind: "season", seasons });
  }
  const rewards = rewardsOf(scoring, c);
  if (c?.week || rewards.length > 0) steps.push({ kind: "week", week: c?.week ?? null, rewards });
  if (c && c.records.length > 0) steps.push({ kind: "records", records: c.records.slice(0, MAX_RECORDS), total: c.records.length });

  const gained = badges.filter((b) => b.levelAfter > b.levelBefore);
  if (gained.length > 0) steps.push({ kind: "badges", changes: gained });
  const progressed = badges
    .filter((b) => b.levelAfter === b.levelBefore && b.progressAfter > b.progressBefore && b.nextThreshold !== null)
    .sort((a, b) => b.progressAfter / b.nextThreshold! - a.progressAfter / a.nextThreshold! || a.name.localeCompare(b.name))
    .slice(0, MAX_PROGRESSED_BADGES);
  if (progressed.length > 0) steps.push({ kind: "badgeProgress", changes: progressed });
  return steps;
}

/** El título del paso con los puntos tapados. En `hidden` no se dice el puesto. */
export function placeTitle(p: MaskedPlace): string {
  if (p.mode === "hidden" || p.me.rank === null) return "Tus puntos";
  return p.passed ? `¡Subiste al ${p.me.rank}.º!` : `Vas ${p.me.rank}.º`;
}

/** Quien quedó justo arriba y a cuánto, ahora y antes de este entrenamiento. `null` si va primero o empata el primer puesto. */
export function aheadOf(rows: MiniStanding[], userId: string, pointsBefore: number): SeasonStandingWindow["ahead"] {
  const i = rows.findIndex((r) => r.userId === userId);
  const above = i > 0 ? rows[i - 1] : undefined;
  if (!above) return null;
  return { name: rowName(above), gap: above.points - rows[i].points, gapBefore: above.points - pointsBefore };
}

/**
 * Récords de peso: el mayor peso de cada ejercicio en este entrenamiento contra el mejor anterior.
 * Sin historial previo del ejercicio no es récord (si no, el primer entrenamiento sería todo récords).
 */
export function findNewRecords(
  current: { exerciseId: string; exerciseName: string; weightKg: number; reps: number | null }[],
  previousBest: Map<string, number>
): NewRecord[] {
  const best = new Map<string, (typeof current)[number]>();
  for (const s of current) {
    if (s.weightKg <= 0) continue;
    const b = best.get(s.exerciseId);
    if (!b || s.weightKg > b.weightKg || (s.weightKg === b.weightKg && (s.reps ?? 0) > (b.reps ?? 0))) best.set(s.exerciseId, s);
  }
  const out: NewRecord[] = [];
  for (const s of best.values()) {
    const prev = previousBest.get(s.exerciseId);
    if (prev !== undefined && s.weightKg > prev) out.push({ ...s, previousKg: prev });
  }
  return out.sort((a, b) => b.weightKg - b.previousKg - (a.weightKg - a.previousKg) || a.exerciseName.localeCompare(b.exerciseName));
}

/** Subió de puesto en la temporada (tenía puesto antes y ahora está más arriba). */
export const climbed = (e: ScoringEffect) => e.rankBefore !== null && e.rankAfter > 0 && e.rankAfter < e.rankBefore;

/**
 * Ventana de `size` filas del ranking (ordenado por puesto) con el usuario y sus vecinos: uno arriba y
 * uno abajo; si es primero o último, se corre para seguir mostrando `size`. Sin el usuario: vacía.
 */
export function standingsWindow<T extends { userId: string }>(rows: T[], userId: string, size = 3): T[] {
  const i = rows.findIndex((r) => r.userId === userId);
  if (i < 0) return [];
  const start = Math.max(0, Math.min(i - 1, rows.length - size));
  return rows.slice(start, start + size);
}

/**
 * Contra quién va el cara a cara, por puntos y no por puesto: el inmediato de adelante, los que empatan (hasta tres) y el
 * inmediato de atrás. Sin nadie de un lado, el segundo del otro. `rows` viene ordenado por puesto.
 */
export function duelRivals(rows: MiniStanding[], userId: string): SeasonStandingWindow["rivals"] {
  const me = rows.find((r) => r.userId === userId);
  if (!me) return [];
  const ahead = rows.filter((r) => r.points > me.points).reverse();
  const behind = rows.filter((r) => r.points < me.points);
  const tied = rows.filter((r) => r.points === me.points && r.userId !== userId).slice(0, 3);
  return [...ahead.slice(0, behind.length ? 1 : 2), ...tied, ...behind.slice(0, ahead.length ? 1 : 2)].map(({ who, points }) => ({ who, points }));
}

/**
 * Orden de las filas ANTES del entrenamiento: los demás no cambiaron sus puntos, el usuario tenía
 * `pointsBefore`. A igual puntaje el usuario queda abajo (todavía no los había pasado).
 */
export function orderBefore(rows: MiniStanding[], userId: string, pointsBefore: number): string[] {
  const pts = (r: MiniStanding) => (r.userId === userId ? pointsBefore : r.points);
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => pts(b.r) - pts(a.r) || (a.r.userId === userId ? 1 : b.r.userId === userId ? -1 : a.i - b.i))
    .map(({ r }) => r.userId);
}

/** Quiénes quedaron entre el puesto nuevo y el anterior: son los que el usuario pasó. */
export function passedUsers(
  standings: Pick<MiniStanding, "userId" | "who" | "hasProfile" | "rank">[],
  userId: string,
  rankBefore: number,
  rankAfter: number
): string[] {
  return standings.filter((s) => s.userId !== userId && s.rank > rankAfter && s.rank <= rankBefore).map(rowName);
}
