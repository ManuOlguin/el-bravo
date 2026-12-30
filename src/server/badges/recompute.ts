// Sin "server-only": scripts/migrate-v2-data.ts lo importa desde tsx (fuera de Next).
import { prisma } from "@/src/lib/db";
import { evaluateBadge, type BadgeDef } from "./evaluate";
import { ALL_SOURCES, loadMetricContext, type Tx } from "./load";
import { computeMetric, isMetricKey, METRIC_SOURCE, NEVER_DROPS, type MetricParams, type MetricSource } from "./metrics";
import type { BadgeChange } from "./types";
import { unitOf } from "./units";

export type CatalogBadge = BadgeDef & { iconKey: string | null };

/** Las insignias activas de la base. Una métrica que este código no conoce se saltea. */
export async function loadBadgeDefs(tx: Tx): Promise<CatalogBadge[]> {
  const badges = await tx.badge.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { levels: { select: { level: true, threshold: true } } },
  });
  const defs: CatalogBadge[] = [];
  for (const b of badges) {
    if (!isMetricKey(b.metric)) {
      console.warn(`[badges] métrica desconocida "${b.metric}" en ${b.code}; se ignora`);
      continue;
    }
    defs.push({
      id: b.id,
      code: b.code,
      name: b.name,
      iconKey: b.iconKey,
      metric: b.metric,
      params: (b.params ?? {}) as MetricParams,
      levels: b.levels,
    });
  }
  return defs;
}

export type BadgeWrite = { badgeId: string; level: number; progress: number; achievedAt: Date | null };
export type BadgePlan = { writes: BadgeWrite[]; changes: BadgeChange[] };

/**
 * Qué cambiaría en las insignias de una persona, sin escribir.
 * Una insignia que se sumó al catálogo después de que la persona ya tenía las suyas se carga sin informarla: lo que
 * ya había hecho no es un logro de hoy, y avisar de todas juntas sería una catarata.
 */
export async function planUserBadges(tx: Tx, user: { id: string; timezone: string }, defs: CatalogBadge[], sources: readonly MetricSource[] = ALL_SOURCES): Promise<BadgePlan> {
  const existing = await tx.userBadge.findMany({ where: { userId: user.id } });
  const prev = new Map(existing.map((ub) => [ub.badgeId, ub]));
  // Si falta alguna fila se calcula todo: quedan cargadas juntas y después cada parte puede ir sola.
  const wanted = defs.every((d) => prev.has(d.id)) ? sources : ALL_SOURCES;
  const ctx = await loadMetricContext(tx, user, wanted);

  const plan: BadgePlan = { writes: [], changes: [] };
  for (const def of defs) {
    if (!wanted.includes(METRIC_SOURCE[def.metric])) continue;
    const before = prev.get(def.id);
    const progressBefore = before?.progress ?? 0;
    const value = computeMetric(def.metric, def.params, ctx);
    const state = evaluateBadge(def, NEVER_DROPS.has(def.metric) ? Math.max(value, progressBefore) : value);
    const levelBefore = before?.level ?? 0;
    const levelChanged = state.level !== levelBefore;
    const progressed = state.progress !== progressBefore;
    if (before && !levelChanged && !progressed) continue;
    const achievedAt = levelChanged ? (state.level > 0 ? ctx.now : null) : (before?.achievedAt ?? null);
    plan.writes.push({ badgeId: def.id, level: state.level, progress: state.progress, achievedAt });
    if ((!before && existing.length > 0) || (!levelChanged && !progressed)) continue;
    plan.changes.push({
      code: def.code,
      name: def.name,
      iconKey: def.iconKey,
      levelBefore,
      levelAfter: state.level,
      progressBefore,
      progressAfter: state.progress,
      nextThreshold: state.nextThreshold,
      floor: def.levels.find((l) => l.level === state.level)?.threshold ?? 0,
      maxLevel: state.maxLevel,
      unit: unitOf(def.code, def.metric),
    });
  }
  return plan;
}

/**
 * Recalcula las insignias del usuario (de por vida), las guarda en `UserBadge` y devuelve solo las que cambiaron de
 * nivel o de progreso. Determinista e idempotente. No avisa: de eso se ocupan `runActivityEffects` y `awardBadges`.
 * `sources`: recalcula solo las que salen de ahí.
 */
/** `timeoutMs` es para los scripts de datos, que corren lejos de la base: la app usa el de siempre. */
export async function recomputeUserBadges(userId: string, opts: { sources?: readonly MetricSource[]; timeoutMs?: number } = {}): Promise<BadgeChange[]> {
  return prisma.$transaction(
    async (tx) => {
      // Lock por usuario: dos recálculos concurrentes se serializan y el diff queda consistente.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
      if (locked.length === 0) return [];
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, timezone: true } });
      const { writes, changes } = await planUserBadges(tx, user, await loadBadgeDefs(tx), opts.sources);
      for (const { badgeId, ...data } of writes) {
        await tx.userBadge.upsert({ where: { userId_badgeId: { userId, badgeId } }, update: data, create: { userId, badgeId, ...data } });
      }
      return changes;
    },
    { timeout: opts.timeoutMs ?? 15000 }
  );
}
