import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { normalize } from "@/src/features/exercises/search";
import { CURATED_ALIAS_LOCALE } from "@/src/features/exercises/types";
import { recomputeUserBadges } from "@/src/server/badges";
import { uniqueSlug } from "@/src/server/exercises/create";
import { notify } from "@/src/server/notifications";
import { recomputeSeason } from "@/src/server/scoring";
import type { AliasGroupInput, IgnoreGroupInput, PromoteGroupInput } from "@/src/schemas/curation";

/**
 * Aplicar una decisión de curaduría (fase 4 rutinas). La dispara SIEMPRE el admin, nunca la IA.
 *
 * Promover y "Es sinónimo de" FUSIONAN los propios en un oficial, en UNA transacción: rutinas e historial pasan a
 * apuntar al oficial, sus nombres quedan como alias y los propios se borran. Lo primero que hace la transacción es
 * bloquear los propios pedidos (`FOR UPDATE`): dos clicks seguidos se serializan y el segundo ya no los encuentra
 * (se borraron) → `{ applied: false }`, sin otro oficial ni avisos repetidos. Avisos y recálculos, después del commit.
 *
 * Reglas que protegen datos de terceros (preflight fase 4):
 * - Una clave normalizada vacía (nombre solo emoji / no latino) NUNCA se usa para buscar homónimos (B1).
 * - Además de los pedidos, se absorben los propios cuyo nombre normalizado es el del destino o el de algún miembro
 *   (copias o importaciones hechas después de que el admin cargó la página). No por nombre en inglés ni alias (N3).
 * - No se agregan alias que ya son nombre, nombre en inglés o alias de OTRO oficial: "un nombre → un oficial" (N2).
 * - El nombre del oficial promovido no puede repetir el de otro oficial (ni un sinónimo suyo). MySQL deja varias filas
 *   con `createdByUserId = NULL` y el mismo nombre, así que la unicidad va acá. Dos "Promover" concurrentes de grupos
 *   distintos con el mismo nombre podrían colarse (lectura no bloqueante): se acepta, hay un solo admin (C5).
 */

type Tx = Prisma.TransactionClient;
const TX_OPTS = { timeout: 30_000, maxWait: 10_000 };

/** Error de negocio con mensaje para el admin (es-AR). */
export class CurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CurationError";
  }
}

export type ApplyResult = { applied: true; exerciseId: string; exerciseName: string; merged: number; notified: number } | { applied: false };

type Member = { id: string; name: string; nameEn: string | null; createdByUserId: string; aliases: string[] };
type Official = { id: string; name: string; nameEn: string | null };
/** Un oficial y todas sus claves normalizadas no vacías (nombre, inglés y alias). */
type OfficialKeys = Official & { keys: Set<string> };
type Merged = { official: Official; members: Member[]; affectedUserIds: string[] };

const keyOf = (s: string | null | undefined) => (s ? normalize(s) : "");

/** Bloquea y devuelve los propios que siguen existiendo (los ya fusionados no vuelven: idempotencia). Nunca un oficial. */
async function lockMembers(tx: Tx, ids: string[]): Promise<Member[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await tx.$queryRaw<{ id: string; name: string; nameEn: string | null; createdByUserId: string }[]>`
    SELECT id, name, nameEn, createdByUserId FROM Exercise
    WHERE id IN (${Prisma.join(unique)}) AND createdByUserId IS NOT NULL
    ORDER BY id FOR UPDATE`;
  if (rows.length === 0) return [];
  const aliases = await tx.exerciseAlias.findMany({ where: { exerciseId: { in: rows.map((r) => r.id) } }, select: { exerciseId: true, alias: true } });
  return rows.map((r) => ({ ...r, aliases: aliases.filter((a) => a.exerciseId === r.id).map((a) => a.alias) }));
}

/**
 * Bloquea los propios (de cualquier usuario, fuera de `members`) cuyo nombre normalizado es `targetKey` o el de algún
 * miembro. Las claves vacías se descartan ANTES de buscar: si no, un miembro "💪" arrastraría todos los solo-emoji.
 */
async function lockHomonyms(tx: Tx, members: Member[], targetKey: string): Promise<Member[]> {
  const keys = new Set([targetKey, ...members.map((m) => keyOf(m.name))].filter((k) => k !== ""));
  if (keys.size === 0) return [];
  const candidates = await tx.exercise.findMany({
    where: { createdByUserId: { not: null }, id: { notIn: members.map((m) => m.id) } },
    select: { id: true, name: true },
  });
  const ids = candidates.filter((e) => {
    const k = keyOf(e.name);
    return k !== "" && keys.has(k);
  });
  return lockMembers(tx, ids.map((e) => e.id));
}

async function loadOfficials(tx: Tx): Promise<OfficialKeys[]> {
  const rows = await tx.exercise.findMany({
    where: { createdByUserId: null },
    select: { id: true, name: true, nameEn: true, aliases: { select: { alias: true } } },
  });
  return rows.map((o) => ({
    id: o.id,
    name: o.name,
    nameEn: o.nameEn,
    keys: new Set([o.name, o.nameEn, ...o.aliases.map((a) => a.alias)].map(keyOf).filter((k) => k !== "")),
  }));
}

/**
 * Pasa rutinas e historial de los propios al oficial, le agrega sus nombres como alias y los borra.
 * `RoutineExercise`/`ActivityExercise` no tienen unique por (padre, ejercicio): una rutina con dos de los fusionados
 * queda con el oficial en las dos posiciones (mismas series, sin mezclarlas). Devuelve los dueños de entrenamientos afectados.
 */
async function mergeInto(tx: Tx, official: Official, members: Member[], officials: OfficialKeys[]): Promise<string[]> {
  const ids = members.map((m) => m.id);
  const affected = await tx.activity.findMany({
    where: { exercises: { some: { exerciseId: { in: ids } } } },
    select: { userId: true },
    distinct: ["userId"],
  });
  await tx.routineExercise.updateMany({ where: { exerciseId: { in: ids } }, data: { exerciseId: official.id } });
  await tx.activityExercise.updateMany({ where: { exerciseId: { in: ids } }, data: { exerciseId: official.id } });

  const existing = await tx.exerciseAlias.findMany({ where: { exerciseId: official.id }, select: { alias: true } });
  const taken = new Set([
    keyOf(official.name),
    keyOf(official.nameEn),
    ...existing.map((a) => keyOf(a.alias)),
    // N2: lo que ya identifica a OTRO oficial no puede pasar a ser alias de este.
    ...officials.filter((o) => o.id !== official.id).flatMap((o) => [...o.keys]),
  ]);
  const aliases = new Set<string>();
  for (const m of members) {
    for (const raw of [m.name, m.nameEn, ...m.aliases]) {
      const a = keyOf(raw).slice(0, 100).trimEnd();
      if (a.length >= 2 && !taken.has(a)) aliases.add(a);
    }
  }
  if (aliases.size > 0) {
    await tx.exerciseAlias.createMany({
      data: [...aliases].map((alias) => ({ exerciseId: official.id, alias, locale: CURATED_ALIAS_LOCALE })),
      skipDuplicates: true, // la colación de MySQL compara sin mayúsculas/acentos: el unique (exerciseId, alias) manda
    });
  }
  // Alias y músculos de los propios se borran en cascada. El filtro por dueño es una red: nunca se borra un oficial.
  const { count } = await tx.exercise.deleteMany({ where: { id: { in: ids }, createdByUserId: { not: null } } });
  if (count !== ids.length) throw new Error(`[curation] se esperaban ${ids.length} borrados y fueron ${count}`);
  return affected.map((a) => a.userId);
}

/** Avisa a cada creador (una vez por fusión) y recalcula insignias y temporadas abiertas de los afectados. Nunca lanza. */
async function afterMerge(r: Merged, kind: "promote" | "alias"): Promise<number> {
  let notified = 0;
  const byCreator = new Map<string, Member[]>();
  for (const m of [...r.members].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    byCreator.set(m.createdByUserId, [...(byCreator.get(m.createdByUserId) ?? []), m]);
  }
  for (const [userId, own] of byCreator) {
    try {
      const keys = await notify({
        recipientIds: [userId],
        type: "exercise_promoted",
        data: { kind, exerciseName: own[0].name, catalogName: r.official.name, exerciseCount: own.length },
        // El id del propio ya no existe después de la fusión: la misma fusión no puede volver a avisar.
        dedupeKey: (rid) => `exercise_promoted:${own[0].id}:${rid}`,
      });
      notified += keys.length;
    } catch (e) {
      console.error("[curation] notify", e);
    }
  }
  // Insignias y premios de temporada dependen de los músculos del ejercicio (series por grupo muscular).
  for (const userId of r.affectedUserIds) {
    try {
      await recomputeUserBadges(userId);
    } catch (e) {
      console.error("[curation] badges", userId, e);
    }
  }
  if (r.affectedUserIds.length > 0) {
    try {
      const seasons = await prisma.season.findMany({
        where: { finalizedAt: null, members: { some: { userId: { in: r.affectedUserIds }, leftAt: null } } },
        select: { id: true },
      });
      for (const s of seasons) {
        try {
          await recomputeSeason(s.id);
        } catch (e) {
          console.error("[curation] season", s.id, e);
        }
      }
    } catch (e) {
      console.error("[curation] seasons", e);
    }
  }
  return notified;
}

const applied = (m: Merged, notified: number): ApplyResult => ({
  applied: true,
  exerciseId: m.official.id,
  exerciseName: m.official.name,
  merged: m.members.length,
  notified,
});

/** Promover: crea el oficial con los datos del admin y fusiona el grupo (y los propios homónimos del canónico o de un miembro). */
export async function promoteGroup(input: PromoteGroupInput): Promise<ApplyResult> {
  const d = input.data;
  const name = d.name.trim().replace(/\s+/g, " ");
  const key = normalize(name);
  // El schema ya lo rechaza; esto es la defensa por si alguien llama sin validar (B1).
  if (!key) throw new CurationError("El nombre necesita letras o números.");

  const merged = await prisma.$transaction(async (tx): Promise<Merged | null> => {
    const requested = await lockMembers(tx, input.exerciseIds); // primera sentencia: bloquea antes de leer nada
    if (requested.length === 0) return null; // ya aplicado
    const members = [...requested, ...(await lockHomonyms(tx, requested, key))];

    const officials = await loadOfficials(tx);
    const clash = officials.find((o) => o.keys.has(key));
    if (clash) throw new CurationError(`Ya existe «${clash.name}» en el catálogo con ese nombre (o como sinónimo). Usá «Unir como sinónimo».`);

    const muscleRows = await tx.muscle.findMany({ where: { slug: { in: d.muscles.map((m) => m.muscleSlug) } }, select: { id: true, slug: true } });
    if (muscleRows.length !== d.muscles.length) throw new CurationError("Hay músculos que no existen. Recargá la página.");
    const muscleId = new Map(muscleRows.map((m) => [m.slug, m.id]));

    const official = await tx.exercise.create({
      data: {
        // El definitivo, cuando ya no existan los propios: uno de ellos puede tener el slug limpio del nombre.
        slug: `tmp-cur-${randomUUID().slice(0, 12)}`,
        name,
        nameEn: d.nameEn,
        description: d.description || null,
        instructions: d.steps.length ? { steps: d.steps, reviewed: false } : Prisma.DbNull,
        equipment: d.equipment,
        measureType: d.measureType,
        tracksWeight: d.tracksWeight,
        createdByUserId: null,
        source: "catalog",
        muscles: { create: d.muscles.map((m) => ({ muscleId: muscleId.get(m.muscleSlug)!, percentage: m.percentage })) },
      },
      select: { id: true, name: true, nameEn: true },
    });
    const affectedUserIds = await mergeInto(tx, official, members, officials);
    await tx.exercise.update({ where: { id: official.id }, data: { slug: await uniqueSlug(name, { db: tx, exceptId: official.id }) } });
    await tx.exerciseCurationSuggestion.deleteMany({ where: { groupKey: input.groupKey } });
    return { official, members, affectedUserIds };
  }, TX_OPTS);

  if (!merged) return { applied: false };
  return applied(merged, await afterMerge(merged, "promote"));
}

/** Sinónimo de X: los nombres del grupo pasan a ser alias del oficial X y se fusiona igual que al promover. */
export async function aliasGroup(input: AliasGroupInput): Promise<ApplyResult> {
  const merged = await prisma.$transaction(async (tx): Promise<Merged | null> => {
    const requested = await lockMembers(tx, input.exerciseIds); // primera sentencia: bloquea antes de leer nada
    if (requested.length === 0) return null; // ya aplicado
    const official = await tx.exercise.findFirst({
      where: { id: input.targetExerciseId, createdByUserId: null },
      select: { id: true, name: true, nameEn: true },
    });
    if (!official) throw new CurationError("Ese ejercicio no es del catálogo oficial.");
    const members = [...requested, ...(await lockHomonyms(tx, requested, keyOf(official.name)))];
    const affectedUserIds = await mergeInto(tx, official, members, await loadOfficials(tx));
    await tx.exerciseCurationSuggestion.deleteMany({ where: { groupKey: input.groupKey } });
    return { official, members, affectedUserIds };
  }, TX_OPTS);

  if (!merged) return { applied: false };
  return applied(merged, await afterMerge(merged, "alias"));
}

/** Ignorar: el grupo se oculta hasta que lo usen más usuarios que ahora (`curationIgnoredUsers`). Idempotente. */
export async function ignoreGroup(input: IgnoreGroupInput): Promise<{ ignored: number }> {
  return prisma.$transaction(async (tx) => {
    const where = { id: { in: input.exerciseIds }, createdByUserId: { not: null } };
    const members = await tx.exercise.findMany({ where, select: { createdByUserId: true } });
    const users = new Set(members.map((m) => m.createdByUserId)).size;
    const { count } = await tx.exercise.updateMany({ where, data: { curationStatus: "ignored", curationIgnoredUsers: users } });
    return { ignored: count };
  }, TX_OPTS);
}
