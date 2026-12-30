/** Textos del objetivo semanal. Puro. */
import type { GoalState } from "@/src/server/stats/goal";

export const daysPerWeek = (n: number) => (n === 1 ? "1 día por semana" : `${n} días por semana`);

/** Detalle de la fila "Objetivo semanal" de Ajustes. */
export const goalRowDetail = ({ current, pending }: GoalState) =>
  pending === null ? daysPerWeek(current) : `${daysPerWeek(current)}. Desde el lunes, ${pending}.`;

/** Lo elegido no es lo de esta semana y va a esperar al lunes. En una cuenta nueva vale enseguida. */
export const waitsForMonday = (value: number, goal: GoalState) => !goal.firstChoice && value !== goal.current;
