/**
 * De dónde salen los puntos de un entrenamiento. No calcula puntos: reparte lo que ya guardó el motor.
 * El número de un entrenamiento es solo lo que sumó él (el día y el tiempo), en todas las pantallas. La semana cumplida y
 * las rachas van aparte (`week`), anotadas al que hizo contar el día que las consiguió.
 */
export type PointsRow = { label: string; points: number };

/** Lo que se consiguió con un entrenamiento además de lo suyo. `met` en falso: solo el bono (la semana activa). */
export type WeekReward = { met: boolean; points: number; bonus: number };

/** Lo que un entrenamiento sumó en una temporada. */
export type WorkoutPoints = {
  seasonId: string;
  seasonName: string;
  groupId: string;
  groupName: string;
  /** Lo del entrenamiento solo. */
  total: number;
  rows: PointsRow[];
  /** Lo que además consiguió: nunca está adentro de `total`. */
  week: WeekReward | null;
  reason: string | null;
  sharedDay: boolean;
  /** Minutos que contó ese día, sumando todos sus entrenamientos. `null` si la actividad no cuenta en la temporada. */
  dayMinutes: number | null;
  minDailyMinutes: number;
};

/** Lo que se ve de un entrenamiento ajeno. */
export type SeasonTotal = Pick<WorkoutPoints, "seasonId" | "seasonName" | "groupId" | "groupName" | "total">;

/** Un renglón de `ScoreEntry` de la semana de este entrenamiento, de la misma persona y temporada. */
export type WeekEntry = {
  kind: "workout" | "weekly_goal" | "streak" | "active_streak";
  activityId: string | null;
  points: number;
  /** Solo en `workout`: día local y hora de inicio. */
  day: string | null;
  startedAtMs: number | null;
  /** Solo en `weekly_goal`: cuántos días pedía la semana. */
  target: number | null;
};

const sum = (entries: WeekEntry[]) => entries.reduce((n, e) => n + e.points, 0);

export function workoutPoints(p: { activityId: string; entries: WeekEntry[]; dayBasePoints: number; durationLabel: string }): {
  total: number;
  rows: PointsRow[];
  week: WeekReward | null;
} {
  const own = p.entries.find((e) => e.kind === "workout" && e.activityId === p.activityId)?.points ?? 0;

  // El que hizo contar cada día: el primero que sumó puntos (antes de llegar al mínimo suman 0).
  const opener = new Map<string, string>();
  for (const e of p.entries
    .filter((x) => x.kind === "workout" && x.points > 0 && x.day && x.activityId)
    .sort((a, b) => (a.startedAtMs ?? 0) - (b.startedAtMs ?? 0))) {
    if (!opener.has(e.day!)) opener.set(e.day!, e.activityId!);
  }
  const days = [...opener.keys()].sort();
  const opens = (day: string | undefined) => day !== undefined && opener.get(day) === p.activityId;

  const goal = p.entries.filter((e) => e.kind === "weekly_goal");
  const metWeek = goal.length > 0 && opens(days[(goal[0].target ?? 0) - 1]);
  const day = days.some((d) => opens(d)) ? Math.min(p.dayBasePoints, own) : 0;
  const bonus =
    (metWeek ? sum(p.entries.filter((e) => e.kind === "streak")) : 0) + (opens(days[0]) ? sum(p.entries.filter((e) => e.kind === "active_streak")) : 0);

  return {
    total: own,
    rows: [
      { label: "El día", points: day },
      { label: p.durationLabel, points: own - day },
    ].filter((r) => r.points > 0),
    week: metWeek || bonus > 0 ? { met: metWeek, points: metWeek ? sum(goal) : 0, bonus } : null,
  };
}

/** Lo que subió tu total: el entrenamiento, y la semana y el bono si los consiguió. */
export const gainedWith = (p: Pick<WorkoutPoints, "total" | "week">) => p.total + (p.week ? p.week.points + p.week.bonus : 0);

/** Al dueño: por qué un entrenamiento sumó poco o nada en una temporada. `null` si no hay nada que aclarar. */
export function pointsNote(p: WorkoutPoints): string | null {
  if (p.dayMinutes === null) return `Esta actividad no cuenta en ${p.seasonName}.`;
  if (p.total > 0) return p.sharedDay ? "Se sumó al tiempo de tu día." : null;
  if (p.dayMinutes < p.minDailyMinutes) return `El día todavía no llega a ${p.minDailyMinutes} minutos.`;
  return "Ese día ya habías llegado al tope.";
}
