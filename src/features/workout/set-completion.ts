/** Qué pasa al tocar el tilde de una serie: con qué se completa y qué falta preguntar. Puro. */
import type { PreviousSetLike } from "./format";
import { isBlank, type ExerciseDraft, type SetDraft } from "./state";

export type CompletionResult =
  | { ok: true; patch: Partial<Omit<SetDraft, "key">> }
  | { ok: false; missing: "reps" | "durationSeconds" };

/**
 * Cada campo vacío toma lo de la vez pasada. Si la serie está toda vacía y no hay vez pasada, copia la serie de
 * arriba (como hoy). Si igual no se sabe cuántas repeticiones o segundos fueron, no se tilda: se pregunta.
 */
export function completeSet(exercise: ExerciseDraft, index: number, previous?: PreviousSetLike): CompletionResult {
  const set = exercise.sets[index];
  const main = exercise.exercise.measureType === "duration" ? "durationSeconds" : "reps";
  const above = index > 0 ? exercise.sets[index - 1] : undefined;
  const source = previous ?? (isBlank(set) ? above : undefined);

  const value = set[main] ?? source?.[main] ?? null;
  if (value === null) return { ok: false, missing: main };

  const patch: Partial<Omit<SetDraft, "key">> = {};
  if (set[main] === null) patch[main] = value;
  if (exercise.exercise.tracksWeight && set.weightKg === null && source && source.weightKg !== null) patch.weightKg = source.weightKg;
  if (set.kind === "drop" && set.drops.every(isBlank) && source?.drops?.length) patch.drops = source.drops;
  return { ok: true, patch };
}
