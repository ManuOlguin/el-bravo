/** Los cinco pasos del asistente de temporada. Puro: qué campo va en cuál y cuál muestra un error. */
import { AWARD_GROUPS, SEASON_AWARD_INFO, SEASON_AWARD_TYPES, type SeasonAwardType } from "@/src/server/scoring/awards";
import type { FormErrors } from "./season-form-state";
import { formatLocalDate } from "@/src/lib/time";
import type { SeasonStatus, SeasonSummary } from "./types";

export const STEPS = ["Nombre y fechas", "Objetivo y puntos", "Qué actividades cuentan", "Premios", "Reglas"] as const;

export function stepOf(key: string): number {
  if (key === "weeklyGoal" || key === "minDailyMinutes" || key === "pointsVisibility") return 2;
  if (key === "categories") return 3;
  if (key.startsWith("award") || key.startsWith("showAward")) return 4;
  if (key.startsWith("rules.")) return 5;
  return 1;
}

export function errorsOfStep(errors: FormErrors, step: number): FormErrors {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => stepOf(k) === step));
}

/** El primer paso con un error, o null. */
export function firstStepWithError(errors: FormErrors): number | null {
  const steps = Object.keys(errors).map(stepOf);
  return steps.length ? Math.min(...steps) : null;
}

export const EDIT_NOTES: Partial<Record<SeasonStatus, string>> = {
  active: "La temporada está en curso. Al guardar se recalculan los puntos de todos. Si cambian las reglas o las fechas, el grupo recibe una notificación.",
  upcoming: "Todavía no empezó: podés cambiar lo que quieras.",
  ended: "Ya terminó y no se cerró. Al guardar se recalculan los puntos de todos.",
};

/** Guardar con el final adelantado cierra antes una temporada en curso: se pregunta. `null`: no hace falta. */
export function endEarlierText(season: Pick<SeasonSummary, "status" | "endDate" | "resultsReveal">, endDate: string, today: string): string | null {
  if (season.status !== "active" || endDate >= season.endDate) return null;
  const when = endDate < today ? "Esa fecha ya pasó: se cierra al guardar." : `Pasa a terminar el ${formatLocalDate(endDate)} en lugar del ${formatLocalDate(season.endDate)}.`;
  const then = season.resultsReveal === "auto" ? "Ahí se congelan los puntos y se publican los resultados." : "Ahí se congelan los puntos y la entrega la hacés cuando quieras.";
  return `${when} ${then} El grupo recibe una notificación.`;
}

export const CONSTANCY_AWARDS: SeasonAwardType[] = ["most_days", "best_streak", "perfect_attendance"];

/** Los demás premios por grupo, con el nombre sin el emoji del catálogo. */
export const OTHER_AWARDS = AWARD_GROUPS.map((g) => ({
  id: g.id,
  label: g.label.replace(/^[^\p{L}]+/u, ""),
  types: SEASON_AWARD_TYPES.filter((t) => SEASON_AWARD_INFO[t].group === g.id && !CONSTANCY_AWARDS.includes(t)),
}));
