/** Textos de "Tus rutinas" en Inicio. Cuál toca y cómo se dice hace cuánto son de `src/features/routines`. */
import type { MuscleWeight } from "@/src/components/game";
import { agoLabel, capitalize, posterReason } from "@/src/features/routines/list";
import type { RoutineUse } from "@/src/features/routines/next";
import { plural } from "@/src/lib/plural";
import { formatDuration, type LocalDate } from "@/src/lib/time";

export type HomeRoutine = RoutineUse & {
  id: string;
  name: string;
  exerciseCount: number;
  /** Los mismos que usa Rutinas: con ellos la portada sale igual en las dos pantallas. */
  muscles: MuscleWeight[];
  /** Lo que suele durar, el mismo dato que en Rutinas. */
  usualMinutes: number | null;
  copiedFrom: string | null;
};

const copied = (r: HomeRoutine) => (!r.lastUsedOn && r.copiedFrom ? `Copiada de ${r.copiedFrom}` : null);

/** Motivo del afiche. */
export const homeReason = (r: HomeRoutine, live: { setsDone: number; setsTotal: number } | null, today: LocalDate): string =>
  (live ? null : copied(r)) ?? posterReason(r, live, today);

/** Datos del afiche: ejercicios y lo que suele durar. */
export function posterFacts(r: HomeRoutine): string[] {
  const exercises = plural(r.exerciseCount, "ejercicio", "ejercicios");
  return r.usualMinutes === null ? [exercises] : [exercises, formatDuration(r.usualMinutes)];
}

/** Detalle de la ficha chica: "Hace 6 días". */
export const tileDetail = (r: HomeRoutine, today: LocalDate): string => copied(r) ?? capitalize(agoLabel(r.lastUsedOn, today));

/** Detalle de la fila cuando ya entrenaste: "Hace 6 días, 58 min". */
export function rowDetail(r: HomeRoutine, today: LocalDate): string {
  const when = tileDetail(r, today);
  return r.lastUsedOn && r.usualMinutes !== null ? `${when}, ${formatDuration(r.usualMinutes)}` : when;
}
