// src/server/actions/curation.int.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
const session = vi.hoisted(() => ({ userId: null as string | null, email: "" }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  const me = () => {
    if (!session.userId) throw new AuthError("UNAUTHENTICATED");
    return { id: session.userId, email: session.email, name: "Yo", photoUrl: null, timezone: "America/Argentina/Buenos_Aires" };
  };
  return { AuthError, requireUser: vi.fn(async () => me()), requirePageUser: vi.fn(async () => me()) };
});
const ai = vi.hoisted(() => ({ client: null as null | { model: string; generateJson: (req: unknown) => Promise<string> } }));
// Como la fase 3: se reemplaza solo `getAiClient`/`isAiEnabled`; `AiError` sigue siendo la clase real.
vi.mock("@/src/server/ai/openai", async (orig) => ({
  ...(await orig<typeof import("@/src/server/ai/openai")>()),
  getAiClient: () => ai.client,
  isAiEnabled: () => ai.client !== null,
}));

import { PROMOTE_OK } from "@/src/server/curation/__fixtures__/ai-responses";
import { loadCurationGroups } from "@/src/server/curation/groups";
import { aliasGroupAction, analyzeCurationGroupAction, analyzeTopGroupsAction, ignoreGroupAction, promoteGroupAction } from "./curation";

const NOT_FOUND = { ok: false, error: "No encontramos lo que buscabas." };

async function fixtures() {
  const admin = await prisma.user.create({ data: { email: "admin@bravo.test", passwordHash: "x", name: "Admin" } });
  const ana = await prisma.user.create({ data: { email: "ana@t.com", passwordHash: "x", name: "Ana" } });
  await prisma.muscle.createMany({
    data: [
      { name: "Espalda", slug: "espalda", groupKey: "back" },
      { name: "Bíceps", slug: "biceps", groupKey: "arms" },
      { name: "Trapecio", slug: "trapecio", groupKey: "back" },
    ],
  });
  const banca = await prisma.exercise.create({ data: { slug: "press-de-banca", name: "Press de Banca" } });
  const remo = await prisma.exercise.create({ data: { slug: "remo-hammer-x", name: "Remo Hammer", createdByUserId: ana.id } });
  const [g] = await loadCurationGroups();
  return { admin, ana, banca, remo, g };
}

describe("curation actions", () => {
  beforeEach(async () => {
    await resetDb();
    session.userId = null;
    process.env.ADMIN_EMAILS = "Admin@Bravo.test";
    ai.client = null;
  });

  it("un usuario logueado que no es admin recibe «no encontrado» y no cambia nada", async () => {
    const f = await fixtures();
    session.userId = f.ana.id;
    session.email = f.ana.email;
    const input = { groupKey: f.g.key, exerciseIds: [f.remo.id] };
    expect(await analyzeCurationGroupAction(f.g.key)).toEqual(NOT_FOUND);
    expect(await analyzeTopGroupsAction()).toEqual(NOT_FOUND);
    expect(await ignoreGroupAction(input)).toEqual(NOT_FOUND);
    expect(await aliasGroupAction({ ...input, targetExerciseId: f.banca.id })).toEqual(NOT_FOUND);
    expect(await promoteGroupAction({ ...input, data: {} })).toEqual(NOT_FOUND);
    expect(await prisma.exercise.findUniqueOrThrow({ where: { id: f.remo.id }, select: { curationStatus: true } })).toEqual({ curationStatus: "pending" });
  });

  it("admin: sin IA configurada, analizar avisa; con IA simulada guarda la sugerencia y la reusa", async () => {
    const f = await fixtures();
    session.userId = f.admin.id;
    session.email = f.admin.email;
    expect(await analyzeCurationGroupAction(f.g.key)).toEqual({ ok: false, error: "La IA no está configurada (falta OPENAI_API_KEY)." });

    const generateJson = vi.fn(async () => JSON.stringify(PROMOTE_OK));
    ai.client = { model: "test", generateJson };
    const r = await analyzeCurationGroupAction(f.g.key);
    expect(r).toMatchObject({ ok: true, data: { cached: false, suggestion: { decision: "promote" } } });
    expect(await analyzeTopGroupsAction()).toMatchObject({ ok: true, data: { analyzed: 0, cached: 1, failed: [] } });
    expect(generateJson).toHaveBeenCalledTimes(1);
    expect(await analyzeCurationGroupAction("no-existe")).toEqual({ ok: false, error: "Ese grupo ya no existe. Recargá la página." });
  });

  it("admin: promover valida los datos editados y aplica; repetir avisa que ya estaba", async () => {
    const f = await fixtures();
    session.userId = f.admin.id;
    session.email = f.admin.email;
    const base = { groupKey: f.g.key, exerciseIds: [f.remo.id] };
    const data = {
      name: "Remo en máquina Hammer", nameEn: "", equipment: "machine", measureType: "reps", tracksWeight: true,
      muscles: [{ muscleSlug: "espalda", percentage: 60 }], description: "", steps: [],
    };
    const bad = await promoteGroupAction({ ...base, data });
    expect(bad).toMatchObject({ ok: false, fieldErrors: { "data.muscles": ["Los porcentajes tienen que sumar 100 % (ahora suman 60 %)"] } });

    const good = await promoteGroupAction({ ...base, data: { ...data, muscles: [{ muscleSlug: "espalda", percentage: 100 }] } });
    expect(good).toMatchObject({ ok: true, message: "«Remo en máquina Hammer» ya es parte del catálogo: fusionamos 1 ejercicio y avisamos a 1 persona." });
    expect(await prisma.exercise.findFirstOrThrow({ where: { name: "Remo en máquina Hammer" }, select: { nameEn: true, instructions: true } })).toEqual({ nameEn: null, instructions: null });
    expect(await promoteGroupAction({ ...base, data: { ...data, muscles: [{ muscleSlug: "espalda", percentage: 100 }] } })).toMatchObject({
      ok: true,
      message: "Ese grupo ya estaba aplicado.",
    });
  });

  it("admin: un choque con el catálogo vuelve como error legible", async () => {
    const f = await fixtures();
    session.userId = f.admin.id;
    session.email = f.admin.email;
    const r = await promoteGroupAction({
      groupKey: f.g.key, exerciseIds: [f.remo.id],
      data: { name: "Press de banca", nameEn: null, equipment: "barbell", measureType: "reps", tracksWeight: true, muscles: [{ muscleSlug: "espalda", percentage: 100 }], description: "", steps: [] },
    });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Ya existe «Press de Banca»") });
  });
});
