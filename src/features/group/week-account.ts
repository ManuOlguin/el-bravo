/** "Tus puntos de la semana": de dónde sale cada punto. Puro: las líneas las escribió el motor (`ScoreEntry`). */
import { formatDuration } from "@/src/lib/time";
import { WEEKDAY_NAMES, weekdayIndex } from "@/src/features/season/format";
import { plural } from "@/src/lib/plural";
import { SCORE_REASON } from "@/src/server/scoring/compute";

export type WeekEntry = {
  kind: "workout" | "weekly_goal" | "streak" | "active_streak" | "award" | "adjustment";
  points: number;
  reason: string | null;
  detail: unknown;
  /** Solo en `workout`. `day` es la fecha local en la zona del grupo. */
  activity: { day: string; label: string; minutes: number } | null;
};
export type WeekLine = { label: string; points: number; note: string | null };

const BONUS_ORDER = ["weekly_goal", "streak", "active_streak", "award", "adjustment"];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const numberIn = (detail: unknown, key: string) => {
  const v = (detail as Record<string, unknown> | null)?.[key];
  return typeof v === "number" ? v : 0;
};

function noteOf(e: WeekEntry, minDailyMinutes: number): string | null {
  if (e.points > 0 || e.reason === null) return null;
  if (e.reason === SCORE_REASON.category || e.reason === SCORE_REASON.merged) return e.reason;
  return `No llegó al mínimo de ${minDailyMinutes} min`;
}

export function weekLines(entries: WeekEntry[], minDailyMinutes: number): WeekLine[] {
  const workouts = entries
    .flatMap((e) => (e.kind === "workout" && e.activity ? [{ e, a: e.activity }] : []))
    .sort((x, y) => x.a.day.localeCompare(y.a.day))
    .map(({ e, a }) => ({ label: `${capital(WEEKDAY_NAMES[weekdayIndex(a.day)])} · ${a.label}, ${formatDuration(a.minutes)}`, points: e.points, note: noteOf(e, minDailyMinutes) }));
  const bonuses = entries
    .filter((e) => e.kind !== "workout" && e.points !== 0)
    .sort((x, y) => BONUS_ORDER.indexOf(x.kind) - BONUS_ORDER.indexOf(y.kind))
    .map((e) => ({
      label:
        e.kind === "weekly_goal"
          ? "Semana cumplida"
          : e.kind === "streak"
            ? `Bono de temporada: ${plural(numberIn(e.detail, "streak"), "semana cumplida", "semanas cumplidas")}`
            : e.kind === "active_streak"
              ? `Bono de temporada: ${plural(numberIn(e.detail, "activeStreak"), "semana activa", "semanas activas")}`
              : e.kind === "award"
                ? "Premio"
                : "Ajuste",
      points: e.points,
      note: null,
    }));
  return [...workouts, ...bonuses];
}

/** "26 + 26 + 6 = 58" (sin las líneas en cero); null si hay menos de dos sumandos. */
export function sumLine(lines: WeekLine[]): string | null {
  const parts = lines.filter((l) => l.points !== 0).map((l) => l.points);
  return parts.length < 2 ? null : `${parts.join(" + ")} = ${parts.reduce((a, b) => a + b, 0)}`;
}
