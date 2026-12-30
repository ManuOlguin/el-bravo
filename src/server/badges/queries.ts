// Sin "server-only": se reexporta desde index.ts, que scripts/migrate-v2-data.ts importa desde tsx.
import { prisma } from "@/src/lib/db";
import { levelDates } from "./level-dates";
import { loadMetricContext } from "./load";
import { isMetricKey, type MetricParams } from "./metrics";
import type { UserBadgeView } from "./types";
import { unitOf } from "./units";

/**
 * Todas las insignias activas (incluidas las de nivel 0), por `sortOrder`, con el estado guardado del usuario.
 * `withDates` suma el día de cada nivel ganado. Lee todos los entrenamientos: solo para las pantallas de insignias.
 */
export async function getUserBadges(userId: string, opts: { withDates?: boolean } = {}): Promise<UserBadgeView[]> {
  const [badges, user] = await Promise.all([
    prisma.badge.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        levels: { orderBy: { level: "asc" }, select: { level: true, threshold: true } },
        users: { where: { userId }, select: { level: true, progress: true, achievedAt: true } },
      },
    }),
    opts.withDates ? prisma.user.findUnique({ where: { id: userId }, select: { id: true, timezone: true } }) : null,
  ]);
  const ctx = user && (await loadMetricContext(prisma, user));
  return badges.map((b) => {
    const ub = b.users[0];
    const level = ub?.level ?? 0;
    const metric = isMetricKey(b.metric) ? b.metric : null;
    const dates = ctx && metric ? levelDates(metric, (b.params ?? {}) as MetricParams, b.levels, ctx) : null;
    return {
      code: b.code,
      name: b.name,
      description: b.description,
      iconKey: b.iconKey,
      level,
      maxLevel: b.levels.length ? b.levels[b.levels.length - 1].level : 0,
      progress: ub?.progress ?? 0,
      nextThreshold: b.levels.find((l) => l.level > level)?.threshold ?? null,
      achievedAt: ub?.achievedAt ?? null,
      unit: metric && unitOf(b.code, metric),
      levels: b.levels.map((l) => ({ ...l, achievedAt: l.level <= level ? (dates?.get(l.level) ?? null) : null })),
    };
  });
}

/** Lo que se ve de las insignias de otra persona: las que ganó, sin cuánto lleva ni cuánto le falta. */
export async function getEarnedBadges(userId: string): Promise<{ badges: UserBadgeView[]; total: number }> {
  const all = await getUserBadges(userId, { withDates: true });
  return { badges: all.filter((b) => b.level > 0).map((b) => ({ ...b, progress: 0, nextThreshold: null })), total: all.length };
}
