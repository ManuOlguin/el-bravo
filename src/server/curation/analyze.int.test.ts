import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { AiError, type AiClient, type AiJsonRequest } from "@/src/server/ai/openai";
import { loadCurationGroups } from "./groups";
import { Prisma } from "@prisma/client";
import { analyzeGroup, analyzeTopGroups, CurationAiError, loadSuggestions, saveSuggestion } from "./analyze";
import { ALIAS_INVENTED, PROMOTE_OK } from "./__fixtures__/ai-responses";

/** Cliente falso: devuelve el JSON como texto, igual que el real (`generateJson`). */
function fakeAi(response: unknown) {
  const generateJson = vi.fn<(req: AiJsonRequest) => Promise<string>>(async () => (typeof response === "string" ? response : JSON.stringify(response)));
  const ai: AiClient = { model: "test", generateJson };
  return { ai, generateJson };
}

async function fixtures() {
  const [ana, beto] = await Promise.all(
    ["Ana", "Beto"].map((name) => prisma.user.create({ data: { email: `${name.toLowerCase()}@t.com`, passwordHash: "x", name } }))
  );
  await prisma.muscle.createMany({
    data: [
      { name: "Espalda", slug: "espalda", groupKey: "back" },
      { name: "Bíceps", slug: "biceps", groupKey: "arms" },
      { name: "Trapecio", slug: "trapecio", groupKey: "back" },
    ],
  });
  await prisma.exercise.create({ data: { slug: "press-de-banca", name: "Press de Banca" } });
  await prisma.exercise.create({ data: { slug: "remo-hammer-ana", name: "Remo Hammer", createdByUserId: ana.id } });
  return { ana, beto };
}

describe("analyzeGroup", () => {
  beforeEach(resetDb);

  it("guarda la sugerencia y la reusa mientras el grupo no cambie", async () => {
    const f = await fixtures();
    const { ai, generateJson } = fakeAi(PROMOTE_OK);
    const [g] = await loadCurationGroups();

    const r1 = await analyzeGroup(g, ai);
    expect(r1).toMatchObject({ cached: false, suggestion: { decision: "promote", data: { name: "Remo en máquina Hammer" } } });
    const call = generateJson.mock.calls[0][0];
    expect(call.schemaName).toBe("exercise_curation");
    expect(call.user).toContain("- Press de Banca");
    expect(call.user).not.toContain("Ana");

    expect(await analyzeGroup(g, ai)).toMatchObject({ cached: true });
    expect(generateJson).toHaveBeenCalledTimes(1);

    // Otro usuario crea el mismo ejercicio: misma key, otro hash → desactualizada y se vuelve a analizar.
    await prisma.exercise.create({ data: { slug: "remo-hammer-beto", name: "remo hammer", createdByUserId: f.beto.id } });
    const [g2] = await loadCurationGroups();
    expect(g2.key).toBe(g.key);
    expect(g2.hash).not.toBe(g.hash);
    expect((await loadSuggestions([g2]))[g2.key]).toMatchObject({ stale: true, suggestion: { decision: "promote" } });
    expect(await analyzeGroup(g2, ai)).toMatchObject({ cached: false });
    expect(generateJson).toHaveBeenCalledTimes(2);
    expect((await loadSuggestions([g2]))[g2.key]).toMatchObject({ stale: false });
    expect(await prisma.exerciseCurationSuggestion.count()).toBe(1);
  });

  it("una respuesta inválida (o que no es JSON) no se guarda", async () => {
    await fixtures();
    const [g] = await loadCurationGroups();
    await expect(analyzeGroup(g, fakeAi(ALIAS_INVENTED).ai)).rejects.toBeInstanceOf(CurationAiError);
    await expect(analyzeGroup(g, fakeAi("{no es json").ai)).rejects.toBeInstanceOf(CurationAiError);
    const failing: AiClient = {
      model: "test",
      generateJson: async () => {
        throw new AiError("timeout", "OpenAI no respondió en 30 s");
      },
    };
    await expect(analyzeGroup(g, failing)).rejects.toBeInstanceOf(AiError);
    expect(await prisma.exerciseCurationSuggestion.count()).toBe(0);
  });

  it("sin músculos cargados falla antes de llamar a la IA", async () => {
    const ana = await prisma.user.create({ data: { email: "a@t.com", passwordHash: "x", name: "Ana" } });
    await prisma.exercise.create({ data: { slug: "remo-hammer-ana", name: "Remo Hammer", createdByUserId: ana.id } });
    const [g] = await loadCurationGroups();
    const { ai, generateJson } = fakeAi(PROMOTE_OK);
    await expect(analyzeGroup(g, ai)).rejects.toBeInstanceOf(CurationAiError);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("analizar los más usados: cuenta analizados, reusados y fallidos", async () => {
    await fixtures();
    const { ai } = fakeAi(PROMOTE_OK);
    expect(await analyzeTopGroups(ai)).toEqual({ analyzed: 1, cached: 0, failed: [] });
    expect(await analyzeTopGroups(ai)).toEqual({ analyzed: 0, cached: 1, failed: [] });
  });

  it("analizar los más usados: un fallo no corta y se loguea una sola vez", async () => {
    await fixtures();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: AiClient = {
      model: "test",
      generateJson: async () => {
        throw new AiError("auth", "key inválida");
      },
    };
    const r = await analyzeTopGroups(failing);
    expect(r).toMatchObject({ analyzed: 0, cached: 0, failed: [{ error: expect.stringContaining("auth") }] });
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});

// El delegate de Prisma es un Proxy: `mockRestore()` borra el método en vez de devolverlo y contamina a los demás archivos.
function restoreUpsert(model: typeof prisma.exerciseCurationSuggestion, original: typeof model.upsert) {
  Object.defineProperty(model, "upsert", { value: original, configurable: true, writable: true });
}

describe("saveSuggestion", () => {
  beforeEach(resetDb);

  it("si otro análisis insertó la fila en el medio (P2002), actualiza y queda una sola con el último payload", async () => {
    const group = { key: "remo hammer", hash: "h2" };
    const model = prisma.exerciseCurationSuggestion;
    const original = model.upsert;
    const spy = vi.spyOn(model, "upsert").mockImplementationOnce((async () => {
      // El otro análisis gana la carrera de inserción; el upsert emulado choca con la unicidad.
      await model.create({ data: { groupKey: group.key, groupHash: "h1", decision: "skip", payload: { decision: "skip", reason: "viejo" } } });
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
    }) as never);
    await saveSuggestion(group, { decision: "skip", reason: "nuevo" });
    spy.mockRestore();
    restoreUpsert(model, original);
    const rows = await model.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ groupHash: "h2", payload: { decision: "skip", reason: "nuevo" } });
  });

  it("otros errores se propagan", async () => {
    const model = prisma.exerciseCurationSuggestion;
    const original = model.upsert;
    const spy = vi.spyOn(model, "upsert").mockRejectedValueOnce(new Error("boom") as never);
    await expect(saveSuggestion({ key: "x", hash: "h" }, { decision: "skip", reason: "r" })).rejects.toThrow("boom");
    spy.mockRestore();
    restoreUpsert(model, original);
  });
});
