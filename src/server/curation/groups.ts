/**
 * Curaduría del catálogo (fase 4 rutinas): agrupa los ejercicios PROPIOS (`createdByUserId != null`) que
 * probablemente son el mismo ejercicio. `groupExercises` es puro; `loadCurationGroups` lee la DB.
 * Sin "server-only": los tests unitarios importan la parte pura (el cliente de Prisma es perezoso).
 */
import { createHash } from "node:crypto";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { levenshteinWithin1, normalize } from "@/src/features/exercises/search";
import type { ExerciseSource } from "@prisma/client";
import type { Equipment, MeasureType } from "@/src/features/exercises/types";

export type CurationExercise = {
  id: string;
  name: string;
  nameEn: string | null;
  createdByUserId: string;
  creatorName: string;
  source: ExerciseSource;
  equipment: Equipment;
  measureType: MeasureType;
  tracksWeight: boolean;
  muscles: { slug: string; percentage: number }[];
  /** Alias ya normalizados (así se guardan en `ExerciseAlias`). */
  aliases: string[];
  curationStatus: "pending" | "ignored";
  curationIgnoredUsers: number | null;
  /** Rutinas y entrenamientos distintos que lo usan. */
  routineIds: string[];
  activityIds: string[];
};

export type CurationGroup = {
  /** Nombre normalizado más repetido (empate: el menor). Identifica la sugerencia guardada. */
  key: string;
  /** sha256 de los miembros (sin el uso): si cambia, la sugerencia queda desactualizada. */
  hash: string;
  /** Más usados primero. */
  members: CurationExercise[];
  names: string[];
  creators: { id: string; name: string }[];
  aiCount: number;
  usage: { users: number; routines: number; workouts: number };
  /** `resurfaced`: estaba ignorado y ahora lo usan más usuarios. */
  status: "pending" | "ignored" | "resurfaced";
};

export type CurationMemberView = Omit<CurationExercise, "routineIds" | "activityIds"> & { routines: number; workouts: number };
export type CurationGroupView = Omit<CurationGroup, "members"> & { members: CurationMemberView[] };

/** Las claves de menos letras solo se unen si son iguales ("curl" ≠ "curo"). */
const MIN_TYPO_LENGTH = 5;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function keysOf(e: CurationExercise): string[] {
  const keys = [normalize(e.name), e.nameEn ? normalize(e.nameEn) : "", ...e.aliases.map(normalize)];
  return [...new Set(keys.filter(Boolean))];
}

function groupKeyOf(members: CurationExercise[]): string {
  const count = new Map<string, number>();
  for (const m of members) {
    const k = normalize(m.name) || m.id;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]))[0][0].slice(0, 100);
}

function groupHashOf(members: CurationExercise[]): string {
  const lines = members
    .map((m) =>
      [
        m.id,
        m.name,
        m.nameEn ?? "",
        m.equipment,
        m.measureType,
        m.tracksWeight ? "1" : "0",
        [...m.muscles].sort((a, b) => cmp(a.slug, b.slug)).map((x) => `${x.slug}:${x.percentage}`).join(","),
      ].join("|")
    )
    .sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

function statusOf(members: CurationExercise[], users: number): CurationGroup["status"] {
  const ignored = members.filter((m) => m.curationStatus === "ignored");
  if (ignored.length === 0) return "pending";
  const threshold = Math.max(...ignored.map((m) => m.curationIgnoredUsers ?? 0));
  return users > threshold ? "resurfaced" : "ignored";
}

export function groupExercises(list: CurationExercise[]): CurationGroup[] {
  const parent = list.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  // 1) Misma clave: nombre normalizado, nombre en inglés o alias.
  const byKey = new Map<string, number>();
  list.forEach((e, i) => {
    for (const k of keysOf(e)) {
      const j = byKey.get(k);
      if (j === undefined) byKey.set(k, i);
      else union(i, j);
    }
  });
  // 2) Claves a distancia de edición ≤ 1 (O(K²) sobre claves distintas; `levenshteinWithin1` corta enseguida).
  const keys = [...byKey.keys()].filter((k) => k.length >= MIN_TYPO_LENGTH);
  for (let a = 0; a < keys.length; a++) {
    for (let b = a + 1; b < keys.length; b++) {
      if (levenshteinWithin1(keys[a], keys[b])) union(byKey.get(keys[a])!, byKey.get(keys[b])!);
    }
  }

  const buckets = new Map<number, CurationExercise[]>();
  list.forEach((e, i) => {
    const r = find(i);
    buckets.set(r, [...(buckets.get(r) ?? []), e]);
  });

  const groups: CurationGroup[] = [...buckets.values()].map((raw) => {
    const members = [...raw].sort(
      (a, b) => b.routineIds.length + b.activityIds.length - (a.routineIds.length + a.activityIds.length) || cmp(a.name, b.name) || cmp(a.id, b.id)
    );
    const users = new Set(members.map((m) => m.createdByUserId)).size;
    return {
      key: groupKeyOf(members),
      hash: groupHashOf(members),
      members,
      names: [...new Set(members.map((m) => m.name))].sort(cmp),
      creators: [...new Map(members.map((m) => [m.createdByUserId, { id: m.createdByUserId, name: m.creatorName }])).values()],
      aiCount: members.filter((m) => m.source === "ai").length,
      usage: {
        users,
        routines: new Set(members.flatMap((m) => m.routineIds)).size,
        workouts: new Set(members.flatMap((m) => m.activityIds)).size,
      },
      status: statusOf(members, users),
    };
  });

  return groups.sort(
    (a, b) => b.usage.users - a.usage.users || b.usage.routines - a.usage.routines || b.usage.workouts - a.usage.workouts || cmp(a.key, b.key)
  );
}

/** Lo que se muestra: pendientes y los ignorados que volvieron porque los usan más usuarios. */
export function visibleGroups<G extends Pick<CurationGroup, "status">>(groups: G[]): G[] {
  return groups.filter((g) => g.status !== "ignored");
}

/** Versión liviana para el cliente: conteos en vez de listas de ids. */
export function toGroupView(g: CurationGroup): CurationGroupView {
  return {
    ...g,
    members: g.members.map(({ routineIds, activityIds, ...m }) => ({ ...m, routines: routineIds.length, workouts: activityIds.length })),
  };
}

export async function loadCurationExercises(): Promise<CurationExercise[]> {
  const rows = await prisma.exercise.findMany({
    where: { createdByUserId: { not: null } },
    select: {
      id: true,
      name: true,
      nameEn: true,
      createdByUserId: true,
      source: true,
      equipment: true,
      measureType: true,
      tracksWeight: true,
      curationStatus: true,
      curationIgnoredUsers: true,
      createdBy: { select: { id: true, name: true, deletedAt: true } },
      aliases: { select: { alias: true } },
      muscles: { select: { percentage: true, muscle: { select: { slug: true } } } },
      routines: { select: { routineId: true } },
      activities: { select: { activityId: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    nameEn: r.nameEn,
    createdByUserId: r.createdByUserId!,
    creatorName: personName(r.createdBy!),
    source: r.source,
    equipment: r.equipment,
    measureType: r.measureType,
    tracksWeight: r.tracksWeight,
    muscles: r.muscles.map((m) => ({ slug: m.muscle.slug, percentage: m.percentage })),
    aliases: r.aliases.map((a) => a.alias),
    curationStatus: r.curationStatus,
    curationIgnoredUsers: r.curationIgnoredUsers,
    routineIds: [...new Set(r.routines.map((x) => x.routineId))],
    activityIds: [...new Set(r.activities.map((x) => x.activityId))],
  }));
}

export async function loadCurationGroups(): Promise<CurationGroup[]> {
  return groupExercises(await loadCurationExercises());
}
