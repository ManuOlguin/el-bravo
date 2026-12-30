/** Cuál toca. Es la única regla de la app: la usan Inicio y Rutinas, y las dos proponen siempre la misma. */
export type RoutineUse = { uses: number; lastUsedOn: string | null };

const MOST_USED = 3;

/** Las tres más usadas, primero la que hace más que no hacés. Las nunca hechas van después; la de hoy, al final. */
export function dueRoutines<T extends RoutineUse>(list: T[], today: string): T[] {
  const group = (r: T) => (r.lastUsedOn === null ? 1 : r.lastUsedOn >= today ? 2 : 0);
  return [...list]
    .sort((a, b) => b.uses - a.uses)
    .slice(0, MOST_USED)
    .sort((a, b) => group(a) - group(b) || (a.lastUsedOn ?? "").localeCompare(b.lastUsedOn ?? ""));
}

export function nextRoutine<T extends RoutineUse>(list: T[], today: string): T | null {
  return dueRoutines(list, today)[0] ?? null;
}
