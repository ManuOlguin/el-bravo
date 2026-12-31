import { z } from "zod";
import { MAX_DROPS } from "@/src/lib/sets";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const optInt = (min: number, max: number, minMsg?: string, maxMsg?: string) =>
  z.preprocess(emptyToNull, z.coerce.number().int().min(min, minMsg).max(max, maxMsg).nullable());
const optNum = (min: number, max: number, minMsg?: string, maxMsg?: string) =>
  z.preprocess(emptyToNull, z.coerce.number().min(min, minMsg).max(max, maxMsg).nullable());

export const setKindSchema = z.enum(["warmup", "approach", "normal", "drop", "failure"]);

const needsValue = { message: "Cada serie necesita repeticiones o tiempo", path: ["reps"] };
const hasValue = (s: { reps: number | null; durationSeconds: number | null }) => s.reps !== null || s.durationSeconds !== null;

/** Una bajada de un dropset ya hecho: con reps o tiempo, igual que la serie. */
export const dropStepSchema = z
  .object({
    reps: optInt(1, 1000, "Mínimo 1 repetición", "Máximo 1000 repeticiones").default(null),
    durationSeconds: optInt(1, 36000, "Mínimo 1 segundo", "Máximo 10 horas").default(null),
    weightKg: optNum(0, 1000, "El peso no puede ser negativo", "Máximo 1000 kg").default(null),
  })
  .refine(hasValue, needsValue);

/** Serie o ejercicio de la rutina al que corresponde. El servidor descarta los que no son de la rutina del entrenamiento. */
const routineLink = z.string().max(64).nullable().optional();

export const setInputSchema = z
  .object({
    kind: setKindSchema.default("normal"),
    reps: optInt(1, 1000, "Mínimo 1 repetición", "Máximo 1000 repeticiones").default(null),
    durationSeconds: optInt(1, 36000, "Mínimo 1 segundo", "Máximo 10 horas").default(null),
    weightKg: optNum(0, 1000, "El peso no puede ser negativo", "Máximo 1000 kg").default(null),
    restSeconds: optInt(0, 3600, "El descanso no puede ser negativo", "Descanso: máximo 1 hora").default(null),
    completed: z.boolean().default(true),
    routineSetId: routineLink,
    /** Bajadas de un dropset, después del primer peso. */
    drops: z.array(dropStepSchema).max(MAX_DROPS, `Máximo ${MAX_DROPS} bajadas`).optional(),
  })
  .refine(hasValue, needsValue);

export const exerciseEntryInputSchema = z.object({
  routineExerciseId: routineLink,
  /** Los seguidos con el mismo número se hicieron en superserie. */
  supersetGroup: z.number().int().min(1).max(1000).nullable().optional(),
  exerciseId: z.string().min(1, "Elegí un ejercicio"),
  notes: z.string().trim().max(500).optional().nullable(),
  sets: z.array(setInputSchema).min(1, "Agregá al menos una serie").max(30, "Máximo 30 series por ejercicio"),
});

export const CUSTOM_CATEGORY_MAX = 40; // VarChar(40) de Activity.customCategoryName

const EMOJI = String.raw`[\p{Extended_Pictographic}\u{1F9B0}-\u{1F9B3}][\uFE0F\p{Emoji_Modifier}]*`;
/** Un emoji compuesto (una familia, una bandera de colores), o un carácter de control o invisible suelto. */
const JOINED_OR_INVISIBLE = new RegExp(String.raw`(${EMOJI}(?:\u200D${EMOJI})+)|[\p{Cc}\p{Cf}]`, "gu");

/** Una sola línea: sin saltos, caracteres invisibles ni espacios de más. Los que unen un emoji compuesto quedan. */
export function cleanCustomCategoryName(v: string): string {
  return v.replace(JOINED_OR_INVISIBLE, (_, emoji?: string) => emoji ?? " ").replace(/\s+/g, " ").trim();
}

export const PUBLIC_NOTE_MAX = 280; // VarChar(280) de Activity.publicNote
export const PRIVATE_NOTE_MAX = 2000;

/** De control (menos el salto de línea) y los que cambian la dirección del texto. Los que unen un emoji no se tocan. */
const UNSAFE = /[\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

/** La nota para los amigos: varias líneas, sin espacios de más ni más de un renglón vacío seguido. */
export function cleanPublicNote(v: string): string {
  return v
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(UNSAFE, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const publicNoteSchema = z
  .string()
  .max(4000)
  .transform(cleanPublicNote)
  .pipe(z.string().max(PUBLIC_NOTE_MAX, `Hasta ${PUBLIC_NOTE_MAX} caracteres.`))
  .transform((v) => v || null)
  .nullable();

/** Las dos notas de un entrenamiento ya guardado. */
export const workoutNotesSchema = z.object({
  publicNote: publicNoteSchema,
  privateNote: z
    .string()
    .trim()
    .max(PRIVATE_NOTE_MAX, `Hasta ${PRIVATE_NOTE_MAX} caracteres.`)
    .transform((v) => v || null)
    .nullable(),
});
export type WorkoutNotesInput = z.input<typeof workoutNotesSchema>;

export const activityInputSchema = z.object({
  clientRequestId: z.string().min(1).max(64),
  activityCategoryId: z.string().min(1, "Elegí el tipo de actividad"),
  /** Solo para "Otra". El servicio lo exige con esa categoría y lo vacía con las demás. */
  customCategoryName: z
    .string()
    .max(200)
    .transform(cleanCustomCategoryName)
    .pipe(z.string().max(CUSTOM_CATEGORY_MAX, `Hasta ${CUSTOM_CATEGORY_MAX} caracteres.`))
    .nullable()
    .optional(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  localTime: z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida"),
  durationMinutes: z.coerce.number().int().min(1, "La duración mínima es 1 minuto").max(1440, "Máximo 24 horas"),
  notes: z.string().trim().max(2000).optional().nullable(),
  /** Lo que ven los amigos. Sin mandarla (`undefined`), al editar queda como estaba. */
  publicNote: publicNoteSchema.optional(),
  routineId: z.string().optional().nullable(),
  exercises: z.array(exerciseEntryInputSchema).max(40, "Máximo 40 ejercicios").default([]),
});

export type SetInput = z.infer<typeof setInputSchema>;
export type ExerciseEntryInput = z.infer<typeof exerciseEntryInputSchema>;
export type ActivityInput = z.infer<typeof activityInputSchema>;
