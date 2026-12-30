/**
 * Notificaciones que dispara el cron diario (12:30 UTC, `vercel.json`): el último día de tu semana y
 * los días que quedan de la temporada. Idempotentes por `dedupeKey`.
 */
import { prisma } from "@/src/lib/db";
import { addDays, dbDateToLocalDate, localDateOf, weekKeyOf } from "@/src/lib/time";
import { fallbackHistory, goalForWeek, type GoalHistory } from "@/src/server/stats/goal";
import { countByWeek, weekCountsDays } from "@/src/server/stats/week";
import { weekCountsDaysFrom } from "@/src/server/stats/week-config";
import { notify } from "./notify";

const DAY_MS = 86_400_000;
/** Solo a quien viene entrenando: al que dejó la app no se lo persigue. */
const RECENT_DAYS = 28;
/** Días antes del final en que se avisa; 0 es el último día. */
export const SEASON_DAYS_LEFT = [7, 3, 0] as const;

type WeekUser = { id: string; timezone: string; weeklyGoal: number };
type WeekProgress = { user: WeekUser; weekKey: string; missing: number; canStillAdd: boolean };

const reminderKey = (userId: string, weekKey: string) => `week_last_day:${userId}:${weekKey}`;

async function weekProgress(users: WeekUser[], now: Date): Promise<WeekProgress[]> {
  if (!users.length) return [];
  const userId = { in: users.map((u) => u.id) };
  const [activities, goals] = await Promise.all([
    prisma.activity.findMany({ where: { userId, startedAt: { gte: new Date(now.getTime() - 9 * DAY_MS) } }, select: { userId: true, startedAt: true } }),
    prisma.userWeeklyGoal.findMany({ where: { userId }, select: { userId: true, effectiveFrom: true, goal: true } }),
  ]);
  const datesOf = Map.groupBy(activities, (a) => a.userId);
  const goalsOf = Map.groupBy(goals, (g) => g.userId);
  const cut = weekCountsDaysFrom();
  return users.map((user) => {
    const weekKey = weekKeyOf(now, user.timezone);
    const dates = (datesOf.get(user.id) ?? []).map((a) => localDateOf(a.startedAt, user.timezone));
    const history: GoalHistory = goalsOf.get(user.id) ?? fallbackHistory(user.weeklyGoal);
    const missing = goalForWeek(history, weekKey) - (countByWeek(dates, cut).get(weekKey) ?? 0);
    // Contando días, otro entrenamiento hoy no suma.
    const canStillAdd = !(weekCountsDays(weekKey, cut) && dates.includes(localDateOf(now, user.timezone)));
    return { user, weekKey, missing, canStillAdd };
  });
}

/** "Hoy es el último día para cumplir tu semana": solo si con entrenar hoy alcanza. Devuelve cuántas creó. */
export async function emitWeekLastDay(now: Date = new Date()): Promise<number> {
  const users = await prisma.user.findMany({
    where: { isActive: true, deletedAt: null, activities: { some: { startedAt: { gte: new Date(now.getTime() - RECENT_DAYS * DAY_MS) } } } },
    select: { id: true, timezone: true, weeklyGoal: true },
  });
  const onSunday = users.filter((u) => addDays(weekKeyOf(now, u.timezone), 6) === localDateOf(now, u.timezone));
  const due = (await weekProgress(onSunday, now)).filter((p) => p.missing === 1 && p.canStillAdd);
  const written = () => prisma.notification.count({ where: { dedupeKey: { in: due.map((p) => reminderKey(p.user.id, p.weekKey)) } } });
  const before = await written();
  for (const p of due) {
    await notify({ recipientIds: [p.user.id], type: "week_last_day", data: { weekKey: p.weekKey }, dedupeKey: (r) => reminderKey(r, p.weekKey) });
  }
  return (await written()) - before;
}

/** Si con lo que acaba de guardar cumplió la semana, el recordatorio deja de estar pendiente. */
export async function settleWeekReminder(userId: string, now: Date = new Date()): Promise<void> {
  const pending = await prisma.notification.findFirst({ where: { recipientId: userId, type: "week_last_day", readAt: null }, select: { id: true } });
  if (!pending) return;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, timezone: true, weeklyGoal: true } });
  const [p] = await weekProgress([user], now);
  if (p.missing > 0) return;
  await prisma.notification.updateMany({ where: { dedupeKey: reminderKey(userId, p.weekKey), readAt: null }, data: { readAt: now } });
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** "Quedan N días de X", en la zona del grupo, a quienes siguen compitiendo. */
export async function emitSeasonDaysLeft(now: Date = new Date()): Promise<string[]> {
  const seasons = await prisma.season.findMany({
    where: { finalizedAt: null, startDate: { lte: new Date(now.getTime() + DAY_MS) }, endDate: { gte: new Date(now.getTime() - 2 * DAY_MS) } },
    select: {
      id: true, name: true, groupId: true, startDate: true, endDate: true,
      group: { select: { name: true, timezone: true, members: { where: { leftAt: null, status: "accepted" }, select: { userId: true } } } },
      members: { where: { disqualifiedAt: { not: null } }, select: { userId: true } },
    },
  });
  const done: string[] = [];
  for (const s of seasons) {
    const today = localDateOf(now, s.group.timezone);
    const [start, end] = [dbDateToLocalDate(s.startDate), dbDateToLocalDate(s.endDate)];
    const days = daysBetween(today, end);
    if (!(SEASON_DAYS_LEFT as readonly number[]).includes(days)) continue;
    // En una temporada corta, avisar a los 7 días sería avisar cuando recién empieza. También saltea la que no empezó.
    if (daysBetween(start, end) + 1 < days * 2) continue;
    // Estar en el grupo es competir, aunque la fila de la temporada todavía no exista.
    const out = new Set(s.members.map((m) => m.userId));
    await notify({
      recipientIds: s.group.members.map((m) => m.userId).filter((id) => !out.has(id)),
      type: "season_days_left",
      groupId: s.groupId,
      seasonId: s.id,
      data: { days, seasonName: s.name, groupName: s.group.name },
      dedupeKey: (r) => `season_days_left:${s.id}:${days}:${r}`,
    });
    done.push(s.id);
  }
  return done;
}
