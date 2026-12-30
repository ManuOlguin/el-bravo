import "server-only";
import { prisma } from "@/src/lib/db";
import { formatDuration } from "@/src/lib/time";
import { withoutDisqualified } from "@/src/server/scoring/queries";
import { openSeasonIds } from "@/src/server/seasons/visibility";
import { gainedWith, workoutPoints, type WeekEntry, type SeasonTotal, type WorkoutPoints } from "../points-breakdown";
import { isSharedDay } from "./queries";

type Detail = { day?: unknown; dayMinutes?: unknown; target?: unknown } | null;
type PointsOf = WorkoutPoints & { activityId: string; userId: string };
const KINDS = ["workout", "weekly_goal", "streak", "active_streak"] as const;

/** Sin filtrar por quién mira: no sale de este archivo. */
async function pointsOf(where: { activityId: string | { in: string[] }; userId?: string; seasonId?: { in: string[] } }): Promise<PointsOf[]> {
  const own = await withoutDisqualified(await prisma.scoreEntry.findMany({
    where: { ...where, kind: "workout" },
    orderBy: { seasonId: "asc" },
    select: {
      activityId: true, seasonId: true, userId: true, weekKey: true, reason: true, detail: true,
      activity: { select: { durationMinutes: true } },
      season: { select: { name: true, dayBasePoints: true, minDailyMinutes: true, groupId: true, group: { select: { name: true } } } },
    },
  }));
  if (own.length === 0) return [];
  const weekOf = (r: { seasonId: string; userId: string; weekKey: string | null }) => [r.seasonId, r.userId, r.weekKey].join("|");
  const weeks = [...new Map(own.map((o) => [weekOf(o), { seasonId: o.seasonId, userId: o.userId, weekKey: o.weekKey }])).values()];
  const rows = await prisma.scoreEntry.findMany({
    where: { kind: { in: [...KINDS] }, OR: weeks },
    select: { seasonId: true, userId: true, weekKey: true, kind: true, activityId: true, points: true, detail: true, activity: { select: { startedAt: true } } },
  });
  return own.map((o) => {
    const entries = rows
      .filter((r) => weekOf(r) === weekOf(o))
      .map<WeekEntry>((r) => {
        const d = r.detail as Detail;
        return {
          kind: r.kind as WeekEntry["kind"],
          activityId: r.activityId,
          points: r.points,
          day: typeof d?.day === "string" ? d.day : null,
          startedAtMs: r.activity?.startedAt.getTime() ?? null,
          target: typeof d?.target === "number" ? d.target : null,
        };
      });
    const detail = o.detail as Detail;
    const activityId = o.activityId!;
    return {
      activityId,
      userId: o.userId,
      seasonId: o.seasonId,
      seasonName: o.season.name,
      groupId: o.season.groupId,
      groupName: o.season.group.name,
      ...workoutPoints({ activityId, entries, dayBasePoints: o.season.dayBasePoints, durationLabel: formatDuration(o.activity?.durationMinutes ?? 0) }),
      reason: o.reason,
      sharedDay: isSharedDay(o.detail),
      dayMinutes: typeof detail?.dayMinutes === "number" ? detail.dayMinutes : null,
      minDailyMinutes: o.season.minDailyMinutes,
    };
  });
}

/**
 * Puntos de un entrenamiento por temporada y, aparte, la semana y las rachas que consiguió. Lo usan el festejo y el detalle.
 * Solo para el dueño: a otra persona no le devuelve nada. De uno ajeno se pide `getWorkoutTotals`.
 */
export async function getWorkoutPoints(activityId: string, viewerId: string): Promise<WorkoutPoints[]> {
  return pointsOf({ activityId, userId: viewerId });
}

/** `points` y `bonus` en `null`: cumplió la semana, y cuánto le dio está tapado para quien mira. */
export type SeenWeek = { seasonId: string; met: boolean; points: number | null; bonus: number | null };

/**
 * Por entrenamiento, la semana y el bono que se consiguieron con él en estas temporadas. Los propios, siempre con sus
 * puntos; los ajenos, según `openSeasonIds`. Un bono ajeno tapado no se nombra. Quien llama ya validó que es del grupo.
 */
export async function getWeekRewards(viewerId: string, activityIds: string[], seasonIds: string[], now: Date = new Date()): Promise<Map<string, SeenWeek>> {
  if (!activityIds.length || !seasonIds.length) return new Map();
  const [all, open] = await Promise.all([pointsOf({ activityId: { in: activityIds }, seasonId: { in: seasonIds } }), openSeasonIds(viewerId, seasonIds, now)]);
  const out = new Map<string, SeenWeek>();
  for (const { activityId, userId, seasonId, week } of all) {
    if (!week || out.has(activityId)) continue;
    if (userId === viewerId || open.has(seasonId)) out.set(activityId, { seasonId, ...week });
    else if (week.met) out.set(activityId, { seasonId, met: true, points: null, bonus: null });
  }
  return out;
}

/**
 * Lo que subió tu total en una temporada por estos entrenamientos, con la semana y los bonos que consiguieron. Es el
 * "+N puntos hoy" de Inicio: un total del día, no el número de un entrenamiento. Para el dueño, como `getWorkoutPoints`.
 */
export async function getPointsGained(activityIds: string[], viewerId: string, seasonId: string | undefined): Promise<number> {
  if (!seasonId) return 0;
  const all = await Promise.all(activityIds.map((id) => getWorkoutPoints(id, viewerId)));
  return all.flat().reduce((n, p) => (p.seasonId === seasonId ? n + gainedWith(p) : n), 0);
}

/**
 * Lo que se ve de un entrenamiento ajeno: lo que sumó él solo en cada temporada, el mismo número que en Actividad. Sin la
 * semana, las rachas ni de dónde salió. Solo de temporadas de los grupos de quien mira y con los puntos a la vista: a quien
 * la sigue desde afuera no le llega ni el nombre de la temporada.
 */
export async function getWorkoutTotals(activityId: string, viewerId: string, now: Date = new Date()): Promise<SeasonTotal[]> {
  const rows = await withoutDisqualified(await prisma.scoreEntry.findMany({
    where: { activityId, kind: "workout" },
    orderBy: { seasonId: "asc" },
    select: { seasonId: true, userId: true, points: true, season: { select: { name: true, groupId: true, group: { select: { name: true } } } } },
  }));
  const open = await openSeasonIds(viewerId, rows.map((r) => r.seasonId), now);
  return rows.filter((r) => open.has(r.seasonId)).map((r) => ({ seasonId: r.seasonId, seasonName: r.season.name, groupId: r.season.groupId, groupName: r.season.group.name, total: r.points }));
}
