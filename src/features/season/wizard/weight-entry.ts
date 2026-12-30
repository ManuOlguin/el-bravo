import { formatWeight } from "../format";
import { clampWeight, WEIGHT_MIN } from "../season-form-state";

/** Un peso escrito a mano: lo que se guarda y, mientras no sea lo mismo que se ve, el aviso. Vacío es `null`. */
export function weightEntry(typed: number | null): { weight: number; note: string | null } {
  if (!typed) return { weight: WEIGHT_MIN, note: `El mínimo es ${formatWeight(WEIGHT_MIN)}. Si no querés que cuente, sacá la actividad de la lista.` };
  const weight = clampWeight(typed);
  return { weight, note: weight === typed ? null : `Se guarda como ${formatWeight(weight)}` };
}
