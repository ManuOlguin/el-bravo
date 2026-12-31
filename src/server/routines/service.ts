import "server-only";
import { Prisma } from "@prisma/client";
import { personName } from "@/src/lib/person";
import { prisma } from "@/src/lib/db";
import { parseDrops } from "@/src/lib/sets";
import { AuthError } from "@/src/server/auth/errors";
import { primaryGroupKeyOf, visibleTo } from "@/src/server/exercises/catalog";
import type { MuscleWeight } from "@/src/components/game";
import { awardBadges } from "@/src/server/badges/award";
import { copyRoutineName, planExerciseCopies } from "./copy-plan";
import { routineMuscles } from "./muscles";
import { buildVisibleNameIndex } from "@/src/server/exercises/name-index";
import { DEFAULT_REST } from "@/src/features/workout/rest-timer";
import { slugify } from "@/prisma/seed/slugify";
import { normalize } from "@/src/features/exercises/search";
import { isPendingExerciseId, PENDING_PREFIX } from "@/src/features/routines-share/match";
import { supersetNumbers } from "@/src/features/workout/superset";
import { GROUP_KEYS, type ExerciseSummary } from "@/src/features/exercises/types";
import {
  routineInputSchema,
  routinesBatchSchema,
  type RoutineForEditor,
  type RoutineInput,
  type RoutineView,
  type RoutineVisibility,
} from "@/src/schemas/routine";

/**
 * Rutinas v2 (W2-1 Task 2): ejercicios ordenados con series objetivo individuales.
 * Solo el dueño las edita o borra; las públicas (fase 2) las lee otro usuario vía `getPublicRoutine`. Todo lo demás
 * es `AuthError("NOT_FOUND")` para cualquier otro, sin filtrar existencia.
 * Las escrituras de ejercicios+series corren en UNA transacción: si algo falla, la rutina queda como estaba.
 */

type Tx = Prisma.TransactionClient;

/** Error de negocio con mensaje para el usuario (es-AR). */
export class RoutineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RoutineError";
  }
}

const exerciseSummarySelect = {
  id: true,
  name: true,
  nameEn: true,
  measureType: true,
  equipment: true,
  tracksWeight: true,
  mediaUrl: true,
  muscles: { select: { percentage: true, muscle: { select: { groupKey: true } } } },
} as const;

type ExerciseRow = Prisma.ExerciseGetPayload<{ select: typeof exerciseSummarySelect }>;

export function toExerciseSummary(e: ExerciseRow): ExerciseSummary {
  return {
    id: e.id,
    name: e.name,
    nameEn: e.nameEn,
    measureType: e.measureType,
    equipment: e.equipment,
    tracksWeight: e.tracksWeight,
    primaryGroupKey: primaryGroupKeyOf(sharesOf(e.muscles)),
    mediaUrl: e.mediaUrl,
  };
}

export { exerciseSummarySelect };

type MuscleRow = { percentage: number; muscle: { groupKey: string } };
const sharesOf = (muscles: MuscleRow[]) => muscles.map((m) => ({ percentage: m.percentage, groupKey: m.muscle.groupKey }));

async function assertOwner(db: Tx | typeof prisma, userId: string, routineId: string) {
  const r = await db.routine.findUnique({ where: { id: routineId }, select: { userId: true } });
  if (!r || r.userId !== userId) throw new AuthError("NOT_FOUND");
}

/** Porcentajes renormalizados a enteros que suman 100 (la IA puede no sumar exacto); el resto va al primero. */
function normalizeShares(percentages: number[]): number[] {
  const total = percentages.reduce((s, p) => s + p, 0);
  if (total === 0) return [];
  const rest = percentages.slice(1).map((p) => Math.round((p * 100) / total));
  return [100 - rest.reduce((s, p) => s + p, 0), ...rest];
}

/** Slug de un ejercicio propio: base legible + sufijo aleatorio (el slug es único global; `name` es único por dueño). */
function privateSlug(name: string): string {
  return `${slugify(name).slice(0, 60) || "ejercicio"}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Crea (o reusa, si ya hay uno visible con el mismo nombre normalizado) los ejercicios nuevos de la rutina
 * y reemplaza los ids `new:<tempId>`. Corre dentro de la transacción de la rutina.
 */
async function resolvePendingExercises(tx: Tx, userId: string, input: RoutineInput): Promise<RoutineInput> {
  const pending = input.exercises.filter((e) => isPendingExerciseId(e.exerciseId));
  if (pending.length === 0) return input;
  const defs = new Map((input.newExercises ?? []).map((n) => [n.tempId, n]));
  const visible = await tx.exercise.findMany({
    where: visibleTo(userId),
    orderBy: { id: "asc" },
    select: { id: true, name: true, createdByUserId: true },
  });
  const byName = buildVisibleNameIndex(visible);
  const muscleRows = await tx.muscle.findMany({ select: { id: true, slug: true } });
  const muscleId = new Map(muscleRows.map((m) => [m.slug, m.id]));
  const tempIdOf = (exerciseId: string) => exerciseId.slice(PENDING_PREFIX.length);
  const resolved = new Map<string, string>();
  for (const p of pending) {
    const tempId = tempIdOf(p.exerciseId);
    if (resolved.has(tempId)) continue;
    const def = defs.get(tempId);
    if (!def) throw new RoutineError("Falta la definición de un ejercicio nuevo. Volvé a importar la rutina.");
    const name = def.name.replace(/\s+/g, " ");
    // Un nombre que normaliza a "" (solo emoji o escritura no latina) no se busca por clave ni se agrega al mapa: cada
    // ejercicio nuevo es distinto. Solo se reusa uno propio con ese mismo nombre, porque (dueño, nombre) es único.
    const key = normalize(def.name);
    const existing = key
      ? byName.get(key)
      : (await tx.exercise.findFirst({ where: { createdByUserId: userId, name }, select: { id: true } }))?.id;
    if (existing) {
      resolved.set(tempId, existing);
      continue;
    }
    // Los músculos que no existen en el catálogo se descartan en silencio.
    const muscles = def.muscles.filter((m) => muscleId.has(m.muscleSlug));
    const shares = normalizeShares(muscles.map((m) => m.percentage));
    const created = await tx.exercise.create({
      data: {
        slug: privateSlug(def.name),
        name,
        nameEn: def.nameEn,
        measureType: def.measureType,
        equipment: def.equipment,
        tracksWeight: def.tracksWeight,
        createdByUserId: userId,
        source: def.source,
        muscles: { create: muscles.map((m, i) => ({ muscleId: muscleId.get(m.muscleSlug)!, percentage: shares[i] })) },
      },
      select: { id: true },
    });
    resolved.set(tempId, created.id);
    if (key) byName.set(key, created.id);
  }
  return {
    ...input,
    newExercises: undefined,
    exercises: input.exercises.map((e) => (isPendingExerciseId(e.exerciseId) ? { ...e, exerciseId: resolved.get(tempIdOf(e.exerciseId))! } : e)),
  };
}

/** Todos los ejercicios existen y el usuario puede verlos (oficiales o propios). */
async function assertExercisesVisible(tx: Tx, userId: string, input: RoutineInput) {
  const ids = [...new Set(input.exercises.map((e) => e.exerciseId))];
  const found = await tx.exercise.count({ where: { id: { in: ids }, ...visibleTo(userId) } });
  if (found !== ids.length) throw new RoutineError("Alguno de los ejercicios ya no existe. Recargá y probá de nuevo.");
}

/** Ids que ya tenía la rutina: ejercicio de la rutina → qué ejercicio es y los ids de sus series. */
type KeptIds = Map<string, { exerciseId: string; setIds: Set<string> }>;

/**
 * `kept`: al editar, los ids que se pueden conservar (de ellos cuelga el historial). Cada uno se usa una sola vez
 * y solo si el ejercicio no cambió; sin `kept` (crear, copiar) todos los ids son nuevos.
 */
async function writeExercises(tx: Tx, routineId: string, input: RoutineInput, kept: KeptIds = new Map()) {
  const groups = supersetNumbers(input.exercises);
  for (const [position, e] of input.exercises.entries()) {
    const prior = e.id ? kept.get(e.id) : undefined;
    const same = prior?.exerciseId === e.exerciseId ? prior : undefined;
    if (same) kept.delete(e.id!);
    await tx.routineExercise.create({
      data: {
        id: same ? e.id! : undefined,
        routineId,
        exerciseId: e.exerciseId,
        position,
        restSeconds: e.restSeconds,
        supersetGroup: groups[position],
        supersetRestSeconds: groups[position] === null ? null : e.superset!.restSeconds,
        notes: e.notes ?? null,
        sets: {
          create: e.sets.map((s, i) => ({
            id: s.id && same?.setIds.delete(s.id) ? s.id : undefined,
            position: i,
            kind: s.kind,
            targetReps: s.targetReps,
            targetDurationSeconds: s.targetDurationSeconds,
            targetWeightKg: s.targetWeightKg,
            targetDrops: s.kind === "drop" && s.targetDrops?.length ? s.targetDrops : undefined, // undefined = NULL en la base
            restSeconds: s.restSeconds,
          })),
        },
      },
    });
  }
}

const supersetFrom = (e: { supersetGroup: number | null; supersetRestSeconds: number | null }) =>
  e.supersetGroup === null ? null : { group: e.supersetGroup, restSeconds: e.supersetRestSeconds ?? DEFAULT_REST };

/** Crea una rutina ya validada dentro de una transacción abierta. */
async function createInTx(tx: Tx, userId: string, parsed: RoutineInput): Promise<string> {
  const input = await resolvePendingExercises(tx, userId, parsed);
  await assertExercisesVisible(tx, userId, input);
  const r = await tx.routine.create({
    data: { userId, name: input.name, notes: input.notes ?? null, visibility: input.visibility ?? "private" },
    select: { id: true },
  });
  await writeExercises(tx, r.id, input);
  return r.id;
}

export async function createRoutine(userId: string, raw: RoutineInput): Promise<{ routineId: string }> {
  const parsed = routineInputSchema.parse(raw);
  const routineId = await prisma.$transaction((tx) => createInTx(tx, userId, parsed));
  return { routineId };
}

/**
 * Varias rutinas importadas de una vez (fase 3b): todas PRIVADAS, en orden y en UNA transacción (si una falla, no queda
 * ninguna ni ningún ejercicio nuevo). Un ejercicio nuevo que aparece en varias se crea con la primera y las siguientes
 * lo reusan: `resolvePendingExercises` vuelve a leer los visibles dentro de la transacción.
 */
export async function createRoutines(userId: string, raws: RoutineInput[]): Promise<{ routineIds: string[] }> {
  const parsed = routinesBatchSchema.parse(raws).map((r) => ({ ...r, visibility: "private" as const }));
  const routineIds = await prisma.$transaction(
    async (tx) => {
      const ids: string[] = [];
      for (const input of parsed) ids.push(await createInTx(tx, userId, input));
      return ids;
    },
    // Hasta 7 × 40 ejercicios contra TiDB: el default de 5 s de Prisma no alcanza.
    { timeout: 30_000, maxWait: 5_000 }
  );
  return { routineIds };
}

/** Reemplaza nombre, notas, ejercicios y series en una transacción (borrar y recrear). `visibility` solo si viene. */
export async function updateRoutine(userId: string, routineId: string, raw: RoutineInput): Promise<void> {
  const parsed = routineInputSchema.parse(raw);
  await prisma.$transaction(async (tx) => {
    await assertOwner(tx, userId, routineId);
    const input = await resolvePendingExercises(tx, userId, parsed);
    await assertExercisesVisible(tx, userId, input);
    const current = await tx.routineExercise.findMany({ where: { routineId }, select: { id: true, exerciseId: true, sets: { select: { id: true } } } });
    const kept: KeptIds = new Map(current.map((e) => [e.id, { exerciseId: e.exerciseId, setIds: new Set(e.sets.map((s) => s.id)) }]));
    await tx.routineExercise.deleteMany({ where: { routineId } });
    await tx.routine.update({
      where: { id: routineId },
      data: { name: input.name, notes: input.notes ?? null, ...(input.visibility ? { visibility: input.visibility } : {}) },
    });
    await writeExercises(tx, routineId, input, kept);
  });
}

const copySourceInclude = {
  user: { select: { id: true, name: true, isActive: true } },
  exercises: {
    orderBy: { position: "asc" },
    include: {
      sets: { orderBy: { position: "asc" } },
      exercise: {
        select: {
          id: true, name: true, nameEn: true, description: true, instructions: true, mediaUrl: true,
          equipment: true, measureType: true, tracksWeight: true, createdByUserId: true,
          muscles: { select: { muscleId: true, percentage: true } },
          aliases: { select: { alias: true, locale: true } },
        },
      },
    },
  },
} as const;

type CopySourceRow = Prisma.RoutineGetPayload<{ include: typeof copySourceInclude }>;
type CopySourceExerciseRow = CopySourceRow["exercises"][number]["exercise"];

/** Duplica un ejercicio propio del autor como privado de `userId` (músculos, equipamiento, tipo, textos y alias). */
async function duplicateExercise(tx: Tx, userId: string, e: CopySourceExerciseRow): Promise<string> {
  // (dueño, nombre) es único: si ya tiene uno con ese mismo nombre (p. ej. nombres solo-emoji, que no se reusan por clave), se usa ese.
  const same = await tx.exercise.findFirst({ where: { createdByUserId: userId, name: e.name }, select: { id: true } });
  if (same) return same.id;
  const row = await tx.exercise.create({
    data: {
      slug: privateSlug(e.name),
      name: e.name,
      nameEn: e.nameEn,
      description: e.description,
      instructions: (e.instructions ?? undefined) as Prisma.InputJsonValue | undefined,
      mediaUrl: e.mediaUrl,
      equipment: e.equipment,
      measureType: e.measureType,
      tracksWeight: e.tracksWeight,
      createdByUserId: userId,
      muscles: { create: e.muscles.map((m) => ({ muscleId: m.muscleId, percentage: m.percentage })) },
      aliases: { create: e.aliases.map((a) => ({ alias: a.alias, locale: a.locale })) },
    },
    select: { id: true },
  });
  return row.id;
}

/**
 * "Copiar a mis rutinas" (pública de otro) o "Duplicar" (propia): rutina nueva PRIVADA de `userId` con los mismos
 * ejercicios y series, en una transacción. Ver `planExerciseCopies` para qué se referencia, reusa o duplica.
 * La privada de otro, una inexistente o la de un autor desactivado → `NOT_FOUND`. `own` = era una rutina del propio usuario.
 */
export async function copyRoutine(userId: string, routineId: string): Promise<{ routineId: string; own: boolean }> {
  const { authorId, ...result } = await prisma.$transaction(
    async (tx) => {
      const src = await tx.routine.findUnique({ where: { id: routineId }, include: copySourceInclude });
      const own = src?.userId === userId;
      if (!src || (!own && (src.visibility !== "public" || !src.user.isActive))) throw new AuthError("NOT_FOUND");

      const visible = await tx.exercise.findMany({
        where: visibleTo(userId),
        orderBy: { id: "asc" },
        select: { id: true, name: true, createdByUserId: true },
      });
      const plan = planExerciseCopies(src.exercises.map((e) => e.exercise), userId, visible);
      const byId = new Map(src.exercises.map((e) => [e.exercise.id, e.exercise]));
      const duplicates = new Map<string, string>(); // sourceId → id del duplicado
      const idFor = new Map<string, string>();
      for (const [exerciseId, d] of plan) {
        if (d.kind === "reference") {
          idFor.set(exerciseId, d.exerciseId);
          continue;
        }
        let dupId = duplicates.get(d.sourceId);
        if (!dupId) {
          dupId = await duplicateExercise(tx, userId, byId.get(d.sourceId)!);
          duplicates.set(d.sourceId, dupId);
        }
        idFor.set(exerciseId, dupId);
      }

      const r = await tx.routine.create({
        data: {
          userId,
          name: copyRoutineName(src.name, own),
          notes: src.notes,
          visibility: "private",
          // Duplicar una propia conserva la atribución del original; copiar de otro apunta a esa rutina y su autor.
          copiedFromRoutineId: own ? src.copiedFromRoutineId : src.id,
          copiedFromUserName: own ? src.copiedFromUserName : personName(src.user).slice(0, 80),
        },
        select: { id: true },
      });
      await writeExercises(tx, r.id, {
        name: src.name,
        notes: src.notes,
        exercises: src.exercises.map((e) => ({
          exerciseId: idFor.get(e.exercise.id)!,
          superset: supersetFrom(e),
          restSeconds: e.restSeconds,
          notes: e.notes,
          sets: e.sets.map((s) => ({
            kind: s.kind,
            targetReps: s.targetReps,
            targetDurationSeconds: s.targetDurationSeconds,
            targetWeightKg: s.targetWeightKg,
            targetDrops: parseDrops(s.targetDrops),
            restSeconds: s.restSeconds,
          })),
        })),
      });
      return { routineId: r.id, own, authorId: src.userId };
    },
    // Hasta 40 ejercicios (+ duplicados) contra TiDB: el default de 5 s de Prisma queda justo.
    { timeout: 20_000, maxWait: 5_000 }
  );
  if (!result.own) await awardBadges(authorId, "copies");
  return result;
}

/** Los entrenamientos hechos con la rutina se conservan (`routineId` → null por `onDelete: SetNull`). */
export async function deleteRoutine(userId: string, routineId: string): Promise<void> {
  await assertOwner(prisma, userId, routineId);
  await prisma.routine.delete({ where: { id: routineId } });
}

const routineEditorInclude = {
  exercises: {
    orderBy: { position: "asc" },
    include: { exercise: { select: exerciseSummarySelect }, sets: { orderBy: { position: "asc" } } },
  },
} as const;

type RoutineEditorRow = Prisma.RoutineGetPayload<{ include: typeof routineEditorInclude }>;

function toRoutineForEditor(r: RoutineEditorRow): RoutineForEditor {
  return {
    id: r.id,
    name: r.name,
    notes: r.notes,
    visibility: r.visibility,
    copiedFromUserName: r.copiedFromUserName,
    exercises: r.exercises.map((re) => ({
      id: re.id,
      exercise: toExerciseSummary(re.exercise),
      superset: supersetFrom(re),
      restSeconds: re.restSeconds,
      notes: re.notes,
      sets: re.sets.map((s) => ({
        id: s.id,
        kind: s.kind,
        targetReps: s.targetReps,
        targetDurationSeconds: s.targetDurationSeconds,
        targetWeightKg: s.targetWeightKg,
        targetDrops: parseDrops(s.targetDrops),
        restSeconds: s.restSeconds,
      })),
    })),
  };
}

/** Solo el dueño (editor, en vivo, "Compartir" desde la tarjeta). */
export async function getRoutineForEditor(userId: string, routineId: string): Promise<RoutineForEditor> {
  const r = await prisma.routine.findUnique({ where: { id: routineId }, include: routineEditorInclude });
  if (!r || r.userId !== userId) throw new AuthError("NOT_FOUND");
  return toRoutineForEditor(r);
}

/**
 * `/routines/[id]` (fase 2): el dueño ve la suya (pública o privada); cualquier otro usuario logueado, solo si es
 * pública y el autor está activo. Si no, `NOT_FOUND` (nunca `FORBIDDEN`: no se revela que existe).
 */
export async function getPublicRoutine(viewerId: string, routineId: string): Promise<RoutineView> {
  const r = await prisma.routine.findUnique({
    where: { id: routineId },
    include: { ...routineEditorInclude, user: { select: { id: true, name: true, photoUrl: true, isActive: true } } },
  });
  const isOwner = r?.userId === viewerId;
  if (!r || (!isOwner && (r.visibility !== "public" || !r.user.isActive))) throw new AuthError("NOT_FOUND");
  return {
    ...toRoutineForEditor(r),
    visibility: r.visibility,
    copiedFromUserName: r.copiedFromUserName,
    owner: { id: r.user.id, name: r.user.name, photoUrl: r.user.photoUrl },
    isOwner,
    muscles: routineMuscles(r.exercises.map((e) => ({ sets: e.sets.length, muscles: sharesOf(e.exercise.muscles) }))),
  };
}

const routineSummarySelect = {
  id: true,
  name: true,
  createdAt: true,
  visibility: true,
  copiedFromUserName: true,
  exercises: {
    select: {
      _count: { select: { sets: true } },
      exercise: { select: { muscles: { select: { percentage: true, muscle: { select: { groupKey: true } } } } } },
    },
  },
} as const;

type RoutineSummaryRow = Prisma.RoutineGetPayload<{ select: typeof routineSummarySelect }>;

export type RoutineSummary = {
  id: string;
  name: string;
  exerciseCount: number;
  setCount: number;
  groupKeys: string[];
  visibility: RoutineVisibility;
  copiedFromUserName: string | null;
  muscles: MuscleWeight[];
};

export type RoutineListItem = RoutineSummary & { lastUsedAt: Date | null; uses: number };

const groupOrder = (k: string) => {
  const i = (GROUP_KEYS as readonly string[]).indexOf(k);
  return i < 0 ? GROUP_KEYS.length : i;
};

function toRoutineSummary(r: RoutineSummaryRow): RoutineSummary {
  const keys = new Set<string>();
  for (const e of r.exercises) {
    const k = primaryGroupKeyOf(sharesOf(e.exercise.muscles));
    if (k) keys.add(k);
  }
  return {
    id: r.id,
    name: r.name,
    exerciseCount: r.exercises.length,
    setCount: r.exercises.reduce((n, e) => n + e._count.sets, 0),
    groupKeys: [...keys].sort((a, b) => groupOrder(a) - groupOrder(b) || a.localeCompare(b)),
    visibility: r.visibility,
    copiedFromUserName: r.copiedFromUserName,
    muscles: routineMuscles(r.exercises.map((e) => ({ sets: e._count.sets, muscles: sharesOf(e.exercise.muscles) }))),
  };
}

/** Rutinas del usuario, las usadas más recientemente primero (después las nuevas). */
export async function listRoutines(userId: string): Promise<RoutineListItem[]> {
  const routines = await prisma.routine.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: routineSummarySelect });
  if (routines.length === 0) return [];
  const used = await prisma.activity.groupBy({
    by: ["routineId"],
    where: { userId, routineId: { in: routines.map((r) => r.id) } },
    _max: { startedAt: true },
    _count: { _all: true },
  });
  const usage = new Map(used.map((u) => [u.routineId, { last: u._max.startedAt, uses: u._count._all }]));
  return routines
    .map((r) => ({ item: { ...toRoutineSummary(r), lastUsedAt: usage.get(r.id)?.last ?? null, uses: usage.get(r.id)?.uses ?? 0 }, createdAt: r.createdAt }))
    .sort(
      (a, b) =>
        (b.item.lastUsedAt?.getTime() ?? 0) - (a.item.lastUsedAt?.getTime() ?? 0) || b.createdAt.getTime() - a.createdAt.getTime()
    )
    .map((x) => x.item);
}

export type RoutineCardItem = RoutineListItem & { usualMinutes: number | null };

const USUAL_SAMPLE = 5;

/** `listRoutines` más lo que suele durar cada una: la mediana de sus últimas cinco veces. */
export async function listRoutineCards(userId: string): Promise<RoutineCardItem[]> {
  const routines = await listRoutines(userId);
  return Promise.all(
    routines.map(async (r) => {
      if (!r.lastUsedAt) return { ...r, usualMinutes: null };
      const last = await prisma.activity.findMany({
        where: { userId, routineId: r.id }, orderBy: { startedAt: "desc" }, take: USUAL_SAMPLE, select: { durationMinutes: true },
      });
      const sorted = last.map((a) => a.durationMinutes).sort((a, b) => a - b);
      return { ...r, usualMinutes: sorted[Math.floor(sorted.length / 2)] ?? null };
    })
  );
}

/** Cuándo la hizo por última vez `userId`. */
export async function getRoutineLastUse(userId: string, routineId: string): Promise<Date | null> {
  const last = await prisma.activity.findFirst({ where: { userId, routineId }, orderBy: { startedAt: "desc" }, select: { startedAt: true } });
  return last?.startedAt ?? null;
}

/** Solo la visibilidad: no pasa por `updateRoutine`, que reescribe los ejercicios. */
export async function setRoutineVisibility(userId: string, routineId: string, visibility: RoutineVisibility): Promise<void> {
  await assertOwner(prisma, userId, routineId);
  await prisma.routine.update({ where: { id: routineId }, data: { visibility } });
}

/** Sección "Rutinas" de un perfil ajeno: solo las públicas (y nada si el autor está desactivado). Sin último uso. */
export async function listPublicRoutines(ownerId: string): Promise<RoutineSummary[]> {
  const rows = await prisma.routine.findMany({
    where: { userId: ownerId, visibility: "public", user: { isActive: true } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: routineSummarySelect,
  });
  return rows.map(toRoutineSummary);
}
