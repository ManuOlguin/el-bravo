/** Bajadas de un dropset y volumen de una serie. Puro: lo usan el cliente y el servidor. */
import { z } from "zod";

export type DropStep = { reps: number | null; durationSeconds: number | null; weightKg: number | null };
export const MAX_DROPS = 8;

const storedStep = z.object({
  reps: z.number().nullable(),
  durationSeconds: z.number().nullable(),
  weightKg: z.number().nullable(),
});

/** Columna JSON → bajadas. NULL o algo que no se entiende → sin bajadas (nunca rompe la pantalla). */
export function parseDrops(v: unknown): DropStep[] {
  const r = z.array(storedStep).safeParse(v);
  return r.success ? r.data.slice(0, MAX_DROPS) : [];
}

const stepVolume = (s: { reps: number | null; weightKg: number | null }) => (s.reps !== null && s.weightKg !== null ? s.reps * s.weightKg : 0);

/** Kilos movidos: peso × reps del primer escalón más el de cada bajada. */
export function setVolumeKg(s: { reps: number | null; weightKg: number | null; drops?: DropStep[] | null }): number {
  return stepVolume(s) + (s.drops ?? []).reduce((n, d) => n + stepVolume(d), 0);
}
