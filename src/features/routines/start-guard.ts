import { liveHref } from "@/src/features/workout/live-draft";
import type { LiveRoutine } from "./live-now";

/** Los links que empiezan un entrenamiento: la pantalla en vivo de una rutina, o la de uno en blanco. */
export const isStartHref = (href: string | null): href is string => !!href && /^\/(routines\/[^/?#]+|workout)\/live$/.test(href);

/**
 * Con un entrenamiento en curso no se empieza otro. `keepCurrent`: el link al que está en curso sigue andando
 * (el detalle de esa rutina, donde dice "Seguir"). En Inicio y en Rutinas se apaga también ese.
 */
export function blocksStart(href: string | null, live: LiveRoutine | null, keepCurrent: boolean): boolean {
  if (!live || !isStartHref(href)) return false;
  return !(keepCurrent && href === liveHref(live.routineId));
}
