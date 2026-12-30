/** El entrenamiento con el que alguien cumplió su semana. Puro. */
import { localDateOf } from "@/src/lib/time";

/**
 * Id del entrenamiento con el que se llegó a `goal`; `null` si no llegó. `activities`: las de esa semana.
 * `countsDays`: esa semana cuenta días distintos (`weekCountsDays`); si no, entrenamientos.
 */
export function weekMetActivityId(activities: { id: string; startedAt: Date }[], goal: number, tz: string, countsDays: boolean): string | null {
  const days = new Set<string>();
  let done = 0;
  for (const a of [...activities].sort((x, y) => x.startedAt.getTime() - y.startedAt.getTime())) {
    const day = localDateOf(a.startedAt, tz);
    if (countsDays && days.has(day)) continue;
    days.add(day);
    if (++done === goal) return a.id;
  }
  return null;
}
