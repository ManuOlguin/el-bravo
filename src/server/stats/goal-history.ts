/** Qué objetivo valía cada semana (R7). Puro: lo usan las métricas de insignias. Guardar y leer está en `goal.ts`. */
export type GoalHistory = Array<{ effectiveFrom: string /* lunes, YYYY-MM-DD */; goal: number }>;

/** Lunes anterior a cualquier entrenamiento: el objetivo que valió "desde siempre". */
export const GOAL_EPOCH = "1970-01-05";
const DEFAULT_GOAL = 3; // igual que `User.weeklyGoal` en el schema

/** El historial de quien todavía no tiene filas: siempre el mismo objetivo. */
export const fallbackHistory = (goal: number): GoalHistory => [{ effectiveFrom: GOAL_EPOCH, goal }];

/**
 * El objetivo que valía esa semana: el de la última fila que empezó ese lunes o antes.
 * Si la semana es anterior a todo el historial, vale el más viejo.
 */
export function goalForWeek(history: GoalHistory, weekStart: string): number {
  const sorted = [...history].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let goal = sorted[0]?.goal ?? DEFAULT_GOAL;
  for (const h of sorted) if (h.effectiveFrom <= weekStart) goal = h.goal;
  return Math.max(1, goal);
}
