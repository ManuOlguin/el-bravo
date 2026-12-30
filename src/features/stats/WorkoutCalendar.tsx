"use client";
import { Card, Icon, IconButton } from "@/src/components/ui";
import { addDays, type LocalDate } from "@/src/lib/time";
import type { DateRange } from "@/src/server/stats";
import { dayName, monthKey, monthTitle, monthWeeks, shiftMonth, type Month } from "./calendar";
import { goalDays } from "./headline";
import { weekTotal, type GoalWeek } from "./weeks";
import "./stats.css";

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

function WeekMark({ week }: { week: GoalWeek }) {
  if (week.done >= week.goal)
    return (
      <>
        <Icon name="check" size={16} className="text-orange" />
        <span className="sr-only">Semana cumplida</span>
      </>
    );
  return (
    <>
      <span aria-hidden="true">
        {weekTotal(week)}/{week.goal}
      </span>
      <span className="sr-only">
        {weekTotal(week)} de {goalDays(week.goal)}
      </span>
    </>
  );
}

/** Un mes con los días entrenados marcados. Solo esos se tocan. */
export function WorkoutCalendar({
  days,
  weeks,
  today,
  period,
  month,
  onMonth,
  picked,
  onPick,
}: {
  /** Cuántos entrenamientos tuvo cada día. */
  days: Record<LocalDate, number>;
  weeks: GoalWeek[];
  today: LocalDate;
  /** Los meses y los días que se miran. Sin período, hasta hoy. */
  period?: DateRange | null;
  month: Month;
  onMonth(month: Month): void;
  picked: LocalDate | null;
  onPick(day: LocalDate): void;
}) {
  const last = period?.to ?? today;
  const isOut = (date: LocalDate) => monthKey(date) !== month || (!!period && (date < period.from || date > period.to));
  const first = Object.keys(days).reduce((min, d) => (d < min ? d : min), last);
  const byWeek = new Map(weeks.map((w) => [w.weekKey, w]));

  return (
    <Card className="stats-calendar">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3">
        <h3 aria-live="polite" className="font-title text-ui-md">
          {monthTitle(month)}
        </h3>
        <span className="flex gap-1">
          <IconButton icon="chevron-left" label="Mes anterior" className="bg-surface-2" disabled={month <= monthKey(first)} onClick={() => onMonth(shiftMonth(month, -1))} />
          <IconButton icon="chevron-right" label="Mes siguiente" className="bg-surface-2" disabled={month >= monthKey(last)} onClick={() => onMonth(shiftMonth(month, 1))} />
        </span>
      </div>
      <div aria-hidden="true" className="stats-calendar-row mt-2 text-center text-ui-xs text-fg-muted">
        {LETTERS.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
      <div className="mt-1 grid gap-[3px]">
        {monthWeeks(month).map((monday) => {
          const week = byWeek.get(monday);
          return (
            <div key={monday} className="stats-calendar-row" data-met={(week && week.done >= week.goal) || undefined}>
              {LETTERS.map((_, i) => {
                const date = addDays(monday, i);
                const count = days[date] ?? 0;
                const look = { className: "stats-calendar-day", "data-out": isOut(date) || undefined, "data-today": date === today || undefined };
                const number = <span>{Number(date.slice(8))}</span>;
                return count ? (
                  <button
                    key={date}
                    type="button"
                    {...look}
                    aria-label={`${dayName(date)}, ${count} ${count === 1 ? "entrenamiento" : "entrenamientos"}`}
                    aria-pressed={date === picked}
                    onClick={() => onPick(date)}
                  >
                    {number}
                  </button>
                ) : (
                  <span key={date} aria-hidden="true" {...look}>
                    {number}
                  </span>
                );
              })}
              <span className="stats-calendar-mark">{week && !week.skipped ? <WeekMark week={week} /> : null}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
