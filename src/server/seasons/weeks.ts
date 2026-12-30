/** Días de esta semana y semanas cumplidas de cada quien. Sale de lo que guardó el motor (`ScoreEntry`). */
import { prisma } from "@/src/lib/db";
import { weekKeyOfLocalDate, weekKeysBetween } from "@/src/lib/time";
import { SCORE_REASON } from "@/src/server/scoring/compute";
import type { PersonWeeks } from "./visibility-core";

/** `today` es la fecha local del grupo. Quien no tiene nada cargado también está en el mapa. */
export async function loadPersonWeeks(
  season: { id: string; startDate: string; endDate: string },
  today: string,
  userIds: string[]
): Promise<Map<string, PersonWeeks>> {
  const started = today < season.startDate ? [] : weekKeysBetween(season.startDate, today < season.endDate ? today : season.endDate);
  const thisWeek = weekKeyOfLocalDate(today);
  const entries =
    started.length && userIds.length
      ? await prisma.scoreEntry.findMany({
          where: { seasonId: season.id, userId: { in: userIds }, kind: { in: ["workout", "weekly_goal"] } },
          select: { userId: true, kind: true, weekKey: true, reason: true, detail: true },
        })
      : [];
  const met = new Set<string>(); // `${userId}|${weekKey}`
  const days = new Map<string, Set<string>>();
  for (const e of entries) {
    if (e.kind === "weekly_goal") {
      met.add(`${e.userId}|${e.weekKey}`);
      continue;
    }
    // Un día suma si no quedó afuera por categoría o por no llegar al mínimo: lo decide el motor.
    if (e.weekKey !== thisWeek || (e.reason !== null && e.reason !== SCORE_REASON.merged)) continue;
    const day = (e.detail as { day?: unknown } | null)?.day;
    if (typeof day === "string") days.set(e.userId, (days.get(e.userId) ?? new Set<string>()).add(day));
  }
  return new Map(
    userIds.map((id) => [id, { weekDays: days.get(id)?.size ?? 0, weeksMet: started.map((k) => met.has(`${id}|${k}`)) }])
  );
}
