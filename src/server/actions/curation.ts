// src/server/actions/curation.ts
"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/src/server/auth/admin";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { getAiClient } from "@/src/server/ai/openai";
import { loadCurationGroups } from "@/src/server/curation/groups";
import { analyzeGroup, analyzeTopGroups, curationErrorMessage, type CurationSuggestion, type TopAnalysis } from "@/src/server/curation/analyze";
import { aliasGroup, CurationError, ignoreGroup, promoteGroup, type ApplyResult } from "@/src/server/curation/apply";
import { plural } from "@/src/features/season/format";
import { aliasGroupInputSchema, ignoreGroupInputSchema, promoteGroupInputSchema } from "@/src/schemas/curation";

/**
 * Curaduría del catálogo (fase 4 rutinas). Todas exigen admin (`requireAdmin`: sesión primero, después
 * `ADMIN_EMAILS`; si no es admin → "No encontramos lo que buscabas."). La IA solo sugiere: aplicar es explícito.
 */

const PATH = "/admin/ejercicios";
const NO_AI = "La IA no está configurada (falta OPENAI_API_KEY).";

function applyMessage(r: ApplyResult): string {
  if (!r.applied) return "Ese grupo ya estaba aplicado.";
  return `«${r.exerciseName}» ya es parte del catálogo: fusionamos ${plural(r.merged, "ejercicio", "ejercicios")} y avisamos a ${plural(r.notified, "persona", "personas")}.`;
}

/** Errores de negocio de la curaduría → mensaje; el resto sigue a `runAction`. */
async function guarded<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof CurationError) return fail(e.message);
    const msg = curationErrorMessage(e);
    if (msg) return fail(msg);
    throw e;
  }
}

export async function analyzeCurationGroupAction(groupKey: string): Promise<ActionResult<{ suggestion: CurationSuggestion; cached: boolean }>> {
  return runAction(async () => {
    await requireAdmin();
    const key = z.string().min(1).max(100).safeParse(groupKey);
    if (!key.success) return fail("Grupo inválido.");
    const ai = getAiClient();
    if (!ai) return fail(NO_AI);
    const group = (await loadCurationGroups()).find((g) => g.key === key.data);
    if (!group) return fail("Ese grupo ya no existe. Recargá la página.");
    return guarded(async () => {
      const r = await analyzeGroup(group, ai);
      revalidatePath(PATH);
      return ok(r, r.cached ? "Ya estaba analizado: el grupo no cambió." : "Listo: mirá la sugerencia.");
    });
  });
}

export async function analyzeTopGroupsAction(): Promise<ActionResult<TopAnalysis>> {
  return runAction(async () => {
    await requireAdmin();
    const ai = getAiClient();
    if (!ai) return fail(NO_AI);
    const r = await analyzeTopGroups(ai, 20);
    revalidatePath(PATH);
    return ok(r, `Analizados: ${r.analyzed} · ya estaban: ${r.cached}${r.failed.length ? ` · con error: ${r.failed.length}` : ""}`);
  });
}

export async function promoteGroupAction(input: unknown): Promise<ActionResult<ApplyResult>> {
  return runAction(async () => {
    await requireAdmin();
    const parsed = parseInput(promoteGroupInputSchema, input);
    if (!parsed.ok) return parsed.result;
    return guarded(async () => {
      const r = await promoteGroup(parsed.data);
      revalidatePath(PATH);
      return ok(r, applyMessage(r));
    });
  });
}

export async function aliasGroupAction(input: unknown): Promise<ActionResult<ApplyResult>> {
  return runAction(async () => {
    await requireAdmin();
    const parsed = parseInput(aliasGroupInputSchema, input);
    if (!parsed.ok) return parsed.result;
    return guarded(async () => {
      const r = await aliasGroup(parsed.data);
      revalidatePath(PATH);
      return ok(r, applyMessage(r));
    });
  });
}

export async function ignoreGroupAction(input: unknown): Promise<ActionResult<{ ignored: number }>> {
  return runAction(async () => {
    await requireAdmin();
    const parsed = parseInput(ignoreGroupInputSchema, input);
    if (!parsed.ok) return parsed.result;
    const r = await ignoreGroup(parsed.data);
    revalidatePath(PATH);
    return ok(r, "Grupo ignorado: vuelve si lo usan más personas.");
  });
}
