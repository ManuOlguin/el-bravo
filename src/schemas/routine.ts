import { z } from "zod";
import type { MuscleWeight } from "@/src/components/game";
import { MAX_DROPS, type DropStep } from "@/src/lib/sets";
import { setKindSchema } from "./workout";
import { MAX_ROUTINES_PER_IMPORT } from "@/src/features/routines-share/import-limits";
import { EQUIPMENT, type ExerciseSummary } from "@/src/features/exercises/types";

/** Número opcional: `""`, `null` o ausente → `null`. */
const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const optInt = (min: number, max: number, minMsg?: string, maxMsg?: string) =>
  z.preprocess(emptyToNull, z.coerce.number().int().min(min, minMsg).max(max, maxMsg).nullable());
const optNum = (min: number, max: number, minMsg?: string, maxMsg?: string) =>
  z.preprocess(emptyToNull, z.coerce.number().min(min, minMsg).max(max, maxMsg).nullable());

/** Bajada objetivo de un dropset: sin valores obligatorios, como la serie. */
const routineDropSchema = z.object({
  reps: optInt(1, 1000, "Mínimo 1 repetición", "Máximo 1000 repeticiones").default(null),
  durationSeconds: optInt(1, 36000, "Mínimo 1 segundo", "Máximo 10 horas").default(null),
  weightKg: optNum(0, 1000, "El peso no puede ser negativo", "Máximo 1000 kg").default(null),
});

/** Id que ya tenía en esta rutina: así conserva su historial. El servidor ignora los que no son de la rutina. */
const keptId = z.string().max(64).nullable().optional();

/** Serie objetivo de una rutina: todo opcional ("3 series" sin reps fijas también vale). */
export const routineSetInputSchema = z.object({
  id: keptId,
  kind: setKindSchema.default("normal"),
  targetReps: optInt(1, 1000, "Mínimo 1 repetición", "Máximo 1000 repeticiones").default(null),
  targetDurationSeconds: optInt(1, 36000, "Mínimo 1 segundo", "Máximo 10 horas").default(null),
  targetWeightKg: optNum(0, 1000, "El peso no puede ser negativo", "Máximo 1000 kg").default(null),
  restSeconds: optInt(0, 3600, "El descanso no puede ser negativo", "Descanso: máximo 1 hora").default(null),
  targetDrops: z.array(routineDropSchema).max(MAX_DROPS, `Máximo ${MAX_DROPS} bajadas`).optional(),
});

/** Los ejercicios seguidos con el mismo `group` van en superserie. Sin mandarlo, va suelto. */
export const supersetInputSchema = z.object({
  group: z.number().int().min(1).max(1000),
  restSeconds: z.number().int().min(0).max(3600, "Descanso: máximo 1 hora"),
});

export const routineExerciseInputSchema = z.object({
  id: keptId,
  superset: supersetInputSchema.nullable().optional(),
  exerciseId: z.string().min(1, "Elegí un ejercicio"),
  restSeconds: optInt(0, 3600, "El descanso no puede ser negativo", "Descanso: máximo 1 hora").default(null),
  notes: z.string().trim().max(500).optional().nullable(),
  sets: z.array(routineSetInputSchema).min(1, "Agregá al menos una serie").max(30, "Máximo 30 series por ejercicio"),
});

/** Ejercicio que todavía no existe: el servidor lo crea (privado del usuario) al guardar la rutina. Misma forma que `NewExerciseDraft`. */
export const newExerciseInputSchema = z.object({
  tempId: z.string().regex(/^[a-z0-9]{1,20}$/i),
  name: z.string().trim().min(2, "El nombre del ejercicio nuevo es muy corto").max(100),
  nameEn: z.string().trim().max(100).nullable().default(null),
  measureType: z.enum(["reps", "duration"]),
  equipment: z.enum(EQUIPMENT),
  tracksWeight: z.boolean(),
  muscles: z.array(z.object({ muscleSlug: z.string().min(1).max(60), percentage: z.number().int().min(1).max(100) })).max(8).default([]),
  source: z.enum(["user", "ai"]).default("user"),
});
export type NewExerciseInput = z.infer<typeof newExerciseInputSchema>;

export const ROUTINE_VISIBILITIES = ["private", "public"] as const;
export const routineVisibilitySchema = z.enum(ROUTINE_VISIBILITIES);
export type RoutineVisibility = z.infer<typeof routineVisibilitySchema>;

export const routineInputSchema = z.object({
  name: z.string().trim().min(1, "Poné un nombre a la rutina").max(100, "Nombre demasiado largo"),
  notes: z.string().trim().max(2000).optional().nullable(),
  /** Opcional: si no viene, `updateRoutine` conserva la actual y `createRoutine` usa "private". */
  visibility: routineVisibilitySchema.optional(),
  exercises: z.array(routineExerciseInputSchema).min(1, "Agregá al menos un ejercicio").max(40, "Máximo 40 ejercicios"),
  /** Definiciones de los ejercicios con id `new:<tempId>` de `exercises`. */
  newExercises: z.array(newExerciseInputSchema).max(40).optional(),
});

/** Varias rutinas importadas de una vez (fase 3b). Cada una se valida como cualquier rutina. */
export const routinesBatchSchema = z
  .array(routineInputSchema)
  .min(1, "Elegí al menos una rutina")
  .max(MAX_ROUTINES_PER_IMPORT, `Máximo ${MAX_ROUTINES_PER_IMPORT} rutinas por vez`);

export type RoutineSetInput = z.infer<typeof routineSetInputSchema>;
export type RoutineExerciseInput = z.infer<typeof routineExerciseInputSchema>;
export type RoutineInput = z.infer<typeof routineInputSchema>;

/** Rutina lista para cargar en un borrador: para editarla (`RoutineEditorScreen`) o entrenarla (`LiveWorkoutScreen`). */
export type RoutineForEditor = {
  id: string;
  name: string;
  notes: string | null;
  /** Solo los llena el server (`getRoutineForEditor`/`getPublicRoutine`); los borradores (importar) no los tienen. */
  visibility?: RoutineVisibility;
  copiedFromUserName?: string | null;
  exercises: {
    /** Ids (acá y en las series): los llena el server; los borradores de importar no los tienen. */
    id?: string;
    exercise: ExerciseSummary;
    superset?: z.infer<typeof supersetInputSchema> | null;
    restSeconds: number | null;
    notes: string | null;
    sets: {
      id?: string;
      kind: z.infer<typeof setKindSchema>;
      targetReps: number | null;
      targetDurationSeconds: number | null;
      targetWeightKg: number | null;
      restSeconds: number | null;
      targetDrops?: DropStep[];
    }[];
  }[];
};

/** `/routines/[id]`: rutina en modo lectura (propia, o pública de otro). Nunca incluye el email del autor. */
export type RoutineView = RoutineForEditor & {
  visibility: RoutineVisibility;
  copiedFromUserName: string | null;
  owner: { id: string; name: string | null; photoUrl: string | null };
  isOwner: boolean;
  /** Cuánto pesa cada grupo muscular: de ahí sale la portada. */
  muscles: MuscleWeight[];
};
