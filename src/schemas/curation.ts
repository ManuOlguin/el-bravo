import { z } from "zod";
import { normalize } from "@/src/features/exercises/search";
import { EQUIPMENT } from "@/src/features/exercises/types";

/** Datos del ejercicio oficial que crea "Promover" (sugeridos por la IA y editados por el admin). */
export const catalogExerciseDataSchema = z
  .object({
    name: z.string().trim().min(2, "El nombre es muy corto").max(100, "El nombre es muy largo (máximo 100 letras)"),
    nameEn: z
      .string()
      .trim()
      .max(100, "El nombre en inglés es muy largo")
      .nullable()
      .transform((v) => v || null),
    equipment: z.enum(EQUIPMENT, { error: "Elegí el equipamiento" }),
    measureType: z.enum(["reps", "duration"]),
    tracksWeight: z.boolean(),
    muscles: z
      .array(z.object({ muscleSlug: z.string().min(1).max(60), percentage: z.number().int().min(1).max(100) }))
      .min(1, "Elegí al menos un músculo")
      .max(8, "Máximo 8 músculos"),
    description: z.string().trim().max(1000, "La descripción es muy larga"),
    steps: z.array(z.string().trim().min(3, "Cada paso necesita al menos 3 letras").max(300)).max(5, "Máximo 5 pasos"),
  })
  .superRefine((v, ctx) => {
    // Un nombre sin letras ni números (solo emoji) normaliza a "": no se puede usar para buscar homónimos.
    if (normalize(v.name) === "") ctx.addIssue({ code: "custom", path: ["name"], message: "El nombre necesita letras o números" });
    const slugs = v.muscles.map((m) => m.muscleSlug);
    if (new Set(slugs).size !== slugs.length) ctx.addIssue({ code: "custom", path: ["muscles"], message: "No repitas músculos" });
    const sum = v.muscles.reduce((s, m) => s + m.percentage, 0);
    if (sum !== 100) ctx.addIssue({ code: "custom", path: ["muscles"], message: `Los porcentajes tienen que sumar 100 % (ahora suman ${sum} %)` });
    if (v.steps.length > 0 && v.steps.length < 3) ctx.addIssue({ code: "custom", path: ["steps"], message: "Poné entre 3 y 5 pasos (o ninguno)" });
  });
export type CatalogExerciseData = z.infer<typeof catalogExerciseDataSchema>;

const exerciseIds = z.array(z.string().min(1).max(64)).min(1, "El grupo está vacío").max(200);
const groupKey = z.string().min(1).max(100);

export const promoteGroupInputSchema = z.object({ groupKey, exerciseIds, data: catalogExerciseDataSchema });
export const aliasGroupInputSchema = z.object({ groupKey, exerciseIds, targetExerciseId: z.string().min(1).max(64) });
export const ignoreGroupInputSchema = z.object({ exerciseIds });
export type PromoteGroupInput = z.infer<typeof promoteGroupInputSchema>;
export type AliasGroupInput = z.infer<typeof aliasGroupInputSchema>;
export type IgnoreGroupInput = z.infer<typeof ignoreGroupInputSchema>;
