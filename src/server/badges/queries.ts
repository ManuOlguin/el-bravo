// Sin "server-only": se reexporta desde index.ts, que scripts/migrate-v2-data.ts importa desde tsx.
import { prisma } from "@/src/lib/db";
import { getGoalHistory } from "@/src/server/stats/goal";
import { weekCountsDaysFrom } from "@/src/server/stats/week-config";
import { levelDates } from "./level-dates";
import { isMetricKey, type MetricParams } from "./metrics";
import { loadMetricActivities } from "./recompute";
import type { UserBadgeView } from "./types";
import { BADGE_UNIT } from "./units";

/**
 * Todas las insignias activas (incluidas las de nivel 0), por `sortOrder`, con el estado guardado del usuario.
 * `withDates` suma el día de cada nivel ganado. Lee todos los entrenamientos: solo para el perfil propio.
 */
export async function getUserBadges(userId: string, opts: { withDates?: boolean } = {}): Promise<UserBadgeView[]> {
  const [badges, user, activities, goals] = await Promise.all([
    prisma.badge.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        levels: { orderBy: { level: "asc" }, select: { level: true, threshold: true } },
        users: { where: { userId }, select: { level: true, progress: true, achievedAt: true } },
      },
    }),
    opts.withDates ? prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } }) : null,
    opts.withDates ? loadMetricActivities(prisma, userId) : [],
    opts.withDates ? getGoalHistory(userId) : [],
  ]);
  const rules = { goals, countsDaysFrom: weekCountsDaysFrom(), now: new Date() };
  return badges.map((b) => {
    const ub = b.users[0];
    const level = ub?.level ?? 0;
    const metric = isMetricKey(b.metric) ? b.metric : null;
    const dates = user && metric ? levelDates(metric, (b.params ?? {}) as MetricParams, b.levels, { ...user, ...rules, activities }) : null;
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
      unit: metric && BADGE_UNIT[metric],
      levels: b.levels.map((l) => ({ ...l, achievedAt: l.level <= level ? (dates?.get(l.level) ?? null) : null })),
    };
  });
}
