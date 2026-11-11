// src/server/curation/apply.int.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
const recompute = vi.hoisted(() => ({
  badges: vi.fn<(userId: string) => Promise<unknown[]>>(async () => []),
  season: vi.fn<(seasonId: string) => Promise<void>>(async () => undefined),
}));
vi.mock("@/src/server/badges", async (orig) => ({ ...(await orig<typeof import("@/src/server/badges")>()), recomputeUserBadges: recompute.badges }));
vi.mock("@/src/server/scoring", async (orig) => ({ ...(await orig<typeof import("@/src/server/scoring")>()), recomputeSeason: recompute.season }));

import { slugify } from "@/prisma/seed/slugify";
import { CURATED_ALIAS_LOCALE } from "@/src/features/exercises/types";
import { promoteGroupInputSchema, type CatalogExerciseData } from "@/src/schemas/curation";
import { copyRoutine, createRoutines } from "@/src/server/routines/service";
import { loadCurationGroups, visibleGroups } from "./groups";
import { aliasGroup, CurationError, ignoreGroup, promoteGroup } from "./apply";

const STEPS = ["Sentate con el pecho apoyado.", "Tirá llevando los codos atrás.", "Evitá: despegar el pecho."];
const DATA = (name: string): CatalogExerciseData => ({
  name, nameEn: "Hammer Strength Row", equipment: "machine", measureType: "reps", tracksWeight: true,
  muscles: [{ muscleSlug: "espalda", percentage: 80 }, { muscleSlug: "biceps", percentage: 20 }],
  description: "Remo sentado en máquina de palancas.", steps: STEPS,
});

const user = (name: string) => prisma.user.create({ data: { email: `${name.toLowerCase()}@t.com`, passwordHash: "x", name } });
const mine = (userId: string, name: string, extra: { nameEn?: string; aliases?: string[] } = {}) =>
  prisma.exercise.create({
    data: {
      slug: `${slugify(name) || "x"}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      createdByUserId: userId,
      nameEn: extra.nameEn,
      ...(extra.aliases ? { aliases: { create: extra.aliases.map((alias) => ({ alias })) } } : {}),
    },
  });

async function fixtures() {
  const [ana, beto] = await Promise.all([user("Ana"), user("Beto")]);
  await prisma.muscle.createMany({
    data: [
      { name: "Espalda", slug: "espalda", groupKey: "back" },
      { name: "Bíceps", slug: "biceps", groupKey: "arms" },
    ],
  });
  const cat = await prisma.activityCategory.create({ data: { slug: "fuerza", name: "Fuerza", usesExercises: true } });
  const banca = await prisma.exercise.create({ data: { slug: "press-de-banca", name: "Press de Banca", aliases: { create: [{ alias: "pecho plano" }] } } });
  const exA = await mine(ana.id, "Remo Hammer");
  const exA2 = await mine(ana.id, "Remo Hamer");
  const exB = await mine(beto.id, "remo hammer", { nameEn: "Hammer Row" });
  // Una rutina con DOS de los ejercicios que se van a fusionar.
  const routine = await prisma.routine.create({
    data: { name: "Espalda", userId: ana.id, exercises: { create: [{ exerciseId: exA.id, position: 0 }, { exerciseId: exA2.id, position: 1 }] } },
  });
  const workout = (userId: string, exerciseId: string) =>
    prisma.activity.create({
      data: {
        userId, activityCategoryId: cat.id, startedAt: new Date("2026-10-20T20:00:00Z"), durationMinutes: 50,
        exercises: { create: [{ exerciseId, position: 0, sets: { create: [{ position: 0, reps: 10, weightKg: 40 }] } }] },
      },
    });
  await workout(ana.id, exA.id);
  await workout(beto.id, exB.id);
  const group = await prisma.group.create({ data: { name: "G" } });
  const season = await prisma.season.create({
    data: { groupId: group.id, name: "T", startDate: new Date("2026-10-01"), endDate: new Date("2026-12-31"), members: { create: [{ userId: ana.id }] } },
  });
  const [g] = visibleGroups(await loadCurationGroups());
  return { ana, beto, banca, exA, exA2, exB, routine, season, g, ids: g.members.map((m) => m.id) };
}

const aliasesOf = async (exerciseId: string) =>
  (await prisma.exerciseAlias.findMany({ where: { exerciseId }, select: { alias: true } })).map((a) => a.alias).sort();

describe("curaduría: aplicar", () => {
  beforeEach(async () => {
    await resetDb();
    vi.clearAllMocks();
  });

  it("promover: crea el oficial, fusiona rutinas e historial, mueve alias, borra los propios, avisa y recalcula", async () => {
    const f = await fixtures();
    expect([...f.ids].sort()).toEqual([f.exA.id, f.exA2.id, f.exB.id].sort());

    const r = await promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Remo en máquina Hammer") });
    expect(r).toMatchObject({ applied: true, exerciseName: "Remo en máquina Hammer", merged: 3, notified: 2 });

    const official = await prisma.exercise.findFirstOrThrow({
      where: { createdByUserId: null, name: "Remo en máquina Hammer" },
      include: { aliases: true, muscles: true },
    });
    expect(official).toMatchObject({ slug: "remo-en-maquina-hammer", source: "catalog", equipment: "machine", description: "Remo sentado en máquina de palancas." });
    expect(official.instructions).toEqual({ steps: STEPS, reviewed: false });
    expect(official.muscles).toHaveLength(2);
    expect(official.aliases.map((a) => a.alias).sort()).toEqual(["hammer row", "remo hamer", "remo hammer"]);
    expect(official.aliases.every((a) => a.locale === CURATED_ALIAS_LOCALE)).toBe(true);

    // La rutina que tenía dos de los fusionados conserva las dos posiciones, ahora con el oficial.
    expect(
      await prisma.routineExercise.findMany({ where: { routineId: f.routine.id }, orderBy: { position: "asc" }, select: { position: true, exerciseId: true } })
    ).toEqual([{ position: 0, exerciseId: official.id }, { position: 1, exerciseId: official.id }]);
    expect(await prisma.activityExercise.count({ where: { exerciseId: official.id } })).toBe(2);
    expect(await prisma.activitySet.count()).toBe(2);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(0);

    const notes = await prisma.notification.findMany({ where: { type: "exercise_promoted" }, select: { recipientId: true, data: true } });
    expect(notes.map((n) => n.recipientId).sort()).toEqual([f.ana.id, f.beto.id].sort());
    expect(notes.find((n) => n.recipientId === f.beto.id)?.data).toMatchObject({ kind: "promote", exerciseName: "remo hammer", catalogName: "Remo en máquina Hammer" });

    expect(new Set(recompute.badges.mock.calls.map((c) => c[0]))).toEqual(new Set([f.ana.id, f.beto.id]));
    expect(recompute.season).toHaveBeenCalledWith(f.season.id);
  });

  it("es idempotente: repetir no duplica ni vuelve a avisar", async () => {
    const f = await fixtures();
    const input = { groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Remo en máquina Hammer") };
    await promoteGroup(input);
    expect(await promoteGroup(input)).toEqual({ applied: false });
    expect(await prisma.exercise.count({ where: { name: "Remo en máquina Hammer" } })).toBe(1);
    expect(await prisma.notification.count()).toBe(2);
  });

  it("dos clicks a la vez: uno aplica y el otro no encuentra nada (filas bloqueadas)", async () => {
    const f = await fixtures();
    const input = { groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Remo en máquina Hammer") };
    const results = await Promise.all([promoteGroup(input), promoteGroup(input)]);
    expect(results.filter((r) => r.applied)).toHaveLength(1);
    expect(results).toContainEqual({ applied: false });
    expect(await prisma.exercise.count({ where: { createdByUserId: null, name: "Remo en máquina Hammer" } })).toBe(1);
    expect(await prisma.notification.count()).toBe(2);
  });

  it("el nombre canónico no puede repetir uno oficial ni un sinónimo suyo (y no toca nada)", async () => {
    const f = await fixtures();
    await expect(promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data: DATA("press de banca") })).rejects.toBeInstanceOf(CurationError);
    await expect(promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Pecho Plano") })).rejects.toThrow(/Press de Banca/);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(3);
    expect(await prisma.exercise.count({ where: { createdByUserId: null } })).toBe(1);
  });

  it("un músculo que no existe → error y no toca nada", async () => {
    const f = await fixtures();
    const data = { ...DATA("Remo en máquina Hammer"), muscles: [{ muscleSlug: "no-existe", percentage: 100 }] };
    await expect(promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data })).rejects.toBeInstanceOf(CurationError);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(3);
    expect(await prisma.exercise.count({ where: { createdByUserId: null } })).toBe(1);
  });

  it("un canónico sin letras ni números se rechaza y NUNCA fusiona los solo-emoji de otros", async () => {
    const f = await fixtures();
    const carla = await user("Carla");
    const emojiAna = await mine(f.ana.id, "💪💪");
    const emojiBeto = await mine(f.beto.id, "💪💪");
    const emojiCarla = await mine(carla.id, "🔥");

    // El schema lo rechaza (la acción del admin valida con este schema)…
    const parsed = promoteGroupInputSchema.safeParse({ groupKey: "k", exerciseIds: [emojiAna.id], data: DATA("💪💪") });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.map((i) => i.message)).toContain("El nombre necesita letras o números");
    // …y el servicio también (defensa).
    await expect(promoteGroup({ groupKey: "k", exerciseIds: [emojiAna.id], data: DATA("💪💪") })).rejects.toBeInstanceOf(CurationError);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(6);

    // Promover el solo-emoji de Ana con un nombre válido: su nombre normaliza a "" → no se buscan homónimos con esa clave.
    const r = await promoteGroup({ groupKey: emojiAna.id, exerciseIds: [emojiAna.id], data: DATA("Remo con mancuerna") });
    expect(r).toMatchObject({ applied: true, merged: 1, notified: 1 });
    expect(await prisma.exercise.count({ where: { id: { in: [emojiBeto.id, emojiCarla.id, f.exA.id, f.exA2.id, f.exB.id] } } })).toBe(5);
    // El nombre vacío no se agrega como alias.
    expect(await aliasesOf(r.applied ? r.exerciseId : "")).toEqual([]);

    // Igual con "Es sinónimo de".
    expect(await aliasGroup({ groupKey: emojiBeto.id, exerciseIds: [emojiBeto.id], targetExerciseId: f.banca.id })).toMatchObject({ merged: 1 });
    expect(await prisma.exercise.count({ where: { id: emojiCarla.id } })).toBe(1);
  });

  it("promover también absorbe propios con el mismo nombre que el canónico", async () => {
    const f = await fixtures();
    const carla = await user("Carla");
    await mine(carla.id, "Remo en maquina hammer");
    await promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Remo en máquina Hammer") });
    expect(await prisma.exercise.count({ where: { createdByUserId: carla.id } })).toBe(0);
    expect(await prisma.notification.count({ where: { recipientId: carla.id } })).toBe(1);
  });

  it("absorbe los propios creados después de cargar la página con el nombre de algún miembro (no por inglés ni alias)", async () => {
    for (const action of ["promote", "alias"] as const) {
      await resetDb();
      const f = await fixtures();
      const [carla, dani] = await Promise.all([user("Carla"), user("Dani")]);
      const late = await mine(carla.id, "remo  HAMER"); // mismo nombre normalizado que exA2
      const byEnglish = await mine(dani.id, "Hammer row"); // = nameEn de exB: no se absorbe
      const other = await mine(dani.id, "Remo con barra");
      const r =
        action === "promote"
          ? await promoteGroup({ groupKey: f.g.key, exerciseIds: f.ids, data: DATA("Remo en máquina Hammer") })
          : await aliasGroup({ groupKey: f.g.key, exerciseIds: f.ids, targetExerciseId: f.banca.id });
      expect(r).toMatchObject({ applied: true, merged: 4, notified: 3 });
      expect(await prisma.exercise.count({ where: { id: late.id } })).toBe(0);
      expect(await prisma.exercise.count({ where: { id: { in: [byEnglish.id, other.id] } } })).toBe(2);
    }
  });

  it("no agrega alias que ya son nombre, nombre en inglés o alias de OTRO oficial (pero fusiona igual)", async () => {
    const f = await fixtures();
    const remoBarra = await prisma.exercise.create({ data: { slug: "remo-con-barra", name: "Remo con barra", nameEn: "Barbell Row" } });
    const carla = await user("Carla");
    const tricky = await mine(carla.id, "Remo Hammer", { nameEn: "Press de banca", aliases: ["pecho plano", "remo con barra", "barbell row", "remo palanca"] });

    const r = await promoteGroup({ groupKey: f.g.key, exerciseIds: [...f.ids, tricky.id], data: DATA("Remo en máquina Hammer") });
    expect(r).toMatchObject({ applied: true, merged: 4 });
    if (!r.applied) return;
    expect(await aliasesOf(r.exerciseId)).toEqual(["hammer row", "remo hamer", "remo hammer", "remo palanca"]);
    expect(await aliasesOf(f.banca.id)).toEqual(["pecho plano"]);
    expect(await aliasesOf(remoBarra.id)).toEqual([]);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(0);

    // Sinónimo: lo mismo, contra los oficiales que no son el destino.
    const dani = await user("Dani");
    const t2 = await mine(dani.id, "Remo T", { aliases: ["pecho plano", "remo en maquina hammer", "hammer strength row", "remo t barra"] });
    await aliasGroup({ groupKey: "remo t", exerciseIds: [t2.id], targetExerciseId: remoBarra.id });
    expect(await aliasesOf(remoBarra.id)).toEqual(["remo t", "remo t barra"]);
  });

  it("fusiona rutinas copiadas de una pública (fase 2) e importadas con IA (source = ai)", async () => {
    const [ana, beto, carla] = await Promise.all([user("Ana"), user("Beto"), user("Carla")]);
    await prisma.muscle.createMany({
      data: [
        { name: "Espalda", slug: "espalda", groupKey: "back" },
        { name: "Bíceps", slug: "biceps", groupKey: "arms" },
      ],
    });
    const exAna = await mine(ana.id, "Remo Hammer");
    const set = { position: 0, targetReps: 10 };
    const pub = await prisma.routine.create({
      data: { name: "Pública", userId: ana.id, visibility: "public", exercises: { create: [{ exerciseId: exAna.id, position: 0, sets: { create: [set] } }] } },
    });
    const { routineId: copied } = await copyRoutine(beto.id, pub.id);
    const { routineIds: [imported] } = await createRoutines(carla.id, [
      {
        name: "Importada",
        notes: null,
        exercises: [{ exerciseId: "new:t1", restSeconds: null, notes: null, sets: [{ kind: "normal", targetReps: 8, targetDurationSeconds: null, targetWeightKg: null, restSeconds: null }] }],
        newExercises: [
          { tempId: "t1", name: "Remo hamer", nameEn: null, measureType: "reps", equipment: "machine", tracksWeight: true, muscles: [{ muscleSlug: "espalda", percentage: 100 }], source: "ai" },
        ],
      },
    ]);
    const betoCopy = await prisma.exercise.findFirstOrThrow({ where: { createdByUserId: beto.id } });
    expect(betoCopy.id).not.toBe(exAna.id);
    expect(await prisma.exercise.count({ where: { createdByUserId: carla.id, source: "ai" } })).toBe(1);

    const [g] = visibleGroups(await loadCurationGroups());
    expect(g.members).toHaveLength(3);
    expect(g.aiCount).toBe(1);

    const r = await promoteGroup({ groupKey: g.key, exerciseIds: g.members.map((m) => m.id), data: DATA("Remo en máquina Hammer") });
    expect(r).toMatchObject({ applied: true, merged: 3, notified: 3 });
    if (!r.applied) return;
    for (const routineId of [pub.id, copied, imported]) {
      expect(await prisma.routineExercise.findMany({ where: { routineId }, select: { exerciseId: true } })).toEqual([{ exerciseId: r.exerciseId }]);
    }
    expect(await prisma.routineSet.count()).toBe(3);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(0);
    // Sin entrenamientos afectados no hay nada que recalcular.
    expect(recompute.badges).not.toHaveBeenCalled();
    expect(recompute.season).not.toHaveBeenCalled();
  });

  it("sinónimo de X: agrega los nombres como alias de X y fusiona igual", async () => {
    const f = await fixtures();
    const r = await aliasGroup({ groupKey: f.g.key, exerciseIds: f.ids, targetExerciseId: f.banca.id });
    expect(r).toMatchObject({ applied: true, exerciseId: f.banca.id, exerciseName: "Press de Banca", merged: 3, notified: 2 });
    const aliases = (await prisma.exerciseAlias.findMany({ where: { exerciseId: f.banca.id }, select: { alias: true } })).map((a) => a.alias).sort();
    expect(aliases).toEqual(["hammer row", "pecho plano", "remo hamer", "remo hammer"]);
    expect(await prisma.routineExercise.count({ where: { exerciseId: f.banca.id } })).toBe(2);
    expect(await prisma.activityExercise.count({ where: { exerciseId: f.banca.id } })).toBe(2);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(0);
    const note = await prisma.notification.findFirstOrThrow({ where: { recipientId: f.beto.id } });
    expect(note.data).toMatchObject({ kind: "alias", catalogName: "Press de Banca" });
    expect(await aliasGroup({ groupKey: f.g.key, exerciseIds: f.ids, targetExerciseId: f.banca.id })).toEqual({ applied: false });
  });

  it("recargar el catálogo (seed) no borra los alias curados", async () => {
    const { prisma: seedDb } = await import("@/prisma/seed/db");
    try {
      // El seed usa su propio cliente: confirmar que apunta a la DB de test ANTES de escribir nada.
      const [{ db }] = await seedDb.$queryRawUnsafe<{ db: string }[]>("SELECT DATABASE() AS db");
      expect(db).toMatch(/_test$/);
      const { seedMuscles } = await import("@/prisma/seed/muscles");
      const { seedExercises } = await import("@/prisma/seed/exercises");
      await seedMuscles();
      await seedExercises();
      const banca = await prisma.exercise.findFirstOrThrow({ where: { slug: "press-de-banca" } });
      const fromJson = await aliasesOf(banca.id);
      const ana = await user("Ana");
      const ex = await mine(ana.id, "Banca con pausa");
      await aliasGroup({ groupKey: "banca con pausa", exerciseIds: [ex.id], targetExerciseId: banca.id });
      const curated = await aliasesOf(banca.id);
      expect(curated).toEqual([...fromJson, "banca con pausa"].sort());

      await seedExercises();
      expect(await aliasesOf(banca.id)).toEqual(curated);
      expect(await prisma.exerciseAlias.findFirst({ where: { exerciseId: banca.id, alias: "banca con pausa" }, select: { locale: true } })).toEqual({
        locale: CURATED_ALIAS_LOCALE,
      });
    } finally {
      await seedDb.$disconnect();
    }
  });

  it("sinónimo de un ejercicio que no es oficial → error", async () => {
    const f = await fixtures();
    await expect(aliasGroup({ groupKey: f.g.key, exerciseIds: [f.exA.id], targetExerciseId: f.exB.id })).rejects.toBeInstanceOf(CurationError);
    expect(await prisma.exercise.count({ where: { createdByUserId: { not: null } } })).toBe(3);
  });

  it("ignorar: oculta el grupo hasta que lo usa otro usuario", async () => {
    const f = await fixtures();
    expect(await ignoreGroup({ exerciseIds: f.ids })).toEqual({ ignored: 3 });
    expect(await prisma.exercise.findMany({ where: { id: { in: f.ids } }, select: { curationStatus: true, curationIgnoredUsers: true } })).toEqual(
      Array(3).fill({ curationStatus: "ignored", curationIgnoredUsers: 2 })
    );
    expect(visibleGroups(await loadCurationGroups())).toEqual([]);
    await mine(f.ana.id, "Remo Hamr"); // misma persona, otra variante: sigue oculto
    expect(visibleGroups(await loadCurationGroups())).toEqual([]);
    await mine((await user("Carla")).id, "Remo Hammer");
    expect(visibleGroups(await loadCurationGroups()).map((g) => g.status)).toEqual(["resurfaced"]);
    // Idempotente: repetir deja el mismo estado (no se compara `ignored`: MySQL cuenta solo filas que cambiaron).
    await ignoreGroup({ exerciseIds: f.ids });
    expect(await prisma.exercise.count({ where: { id: { in: f.ids }, curationStatus: "ignored", curationIgnoredUsers: 2 } })).toBe(3);
  });
});
