import type { Prisma } from "@prisma/client";
import { entryDay, isCounted } from "./board-data";
import type { StatsEntry } from "./group-stats";

/** Lo que hay que leer de `ScoreEntry` (kind `workout`) para los números del grupo. */
export const countedEntrySelect = {
  userId: true,
  weekKey: true,
  reason: true,
  detail: true,
  activity: { select: { customCategoryName: true, activityCategory: { select: { slug: true, name: true } } } },
} satisfies Prisma.ScoreEntrySelect;

/** Los entrenamientos de un día que sumó. */
export function countedEntries(rows: Prisma.ScoreEntryGetPayload<{ select: typeof countedEntrySelect }>[]): StatsEntry[] {
  return rows.flatMap((e) => {
    const day = isCounted(e.reason) ? entryDay(e.detail) : null;
    return day && e.weekKey ? [{ userId: e.userId, weekKey: e.weekKey, day, activity: e.activity }] : [];
  });
}
