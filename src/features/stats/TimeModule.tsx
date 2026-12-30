"use client";
import { useState } from "react";
import { Button, Card, ListRow, Sheet } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import type { LocalDate, WeekKey } from "@/src/lib/time";
import type { DateRange } from "@/src/server/stats";
import { Facts } from "./Bars";
import { formatHours, formatInt, formatKg } from "./format";
import { goalDays } from "./headline";
import { showWeek } from "./useMonthHistory";
import { averageMinutes, cutWeek, weekTitle, weekTotal, type GoalWeek, type WeekMinutes } from "./weeks";
import "./stats.css";

const workoutsLabel = (n: number) => `${formatInt(n)} ${n === 1 ? "entrenamiento" : "entrenamientos"}`;

/** "¿Cuánto entrenás?": el tiempo del período, lo que levantaste y una barra por semana. */
export function TimeModule({
  weeks,
  goalWeeks,
  workouts,
  minutes,
  volumeKg,
  sets,
  phrase,
  period,
  today,
  current,
}: {
  weeks: WeekMinutes[];
  goalWeeks: GoalWeek[];
  workouts: number;
  minutes: number;
  volumeKg: number;
  sets: number;
  phrase: string;
  period: DateRange;
  today: LocalDate;
  current: WeekKey;
}) {
  const [open, setOpen] = useState(false);
  const average = averageMinutes(weeks);
  const max = Math.max(1, ...weeks.map((w) => w.minutes));
  const reading = `Cada barra es una semana. La línea es tu promedio: ${formatHours(average)}.`;
  const goals = new Map(goalWeeks.filter((w) => !w.skipped).map((w) => [w.weekKey, w]));
  const facts = [
    ...(volumeKg > 0 ? [{ label: "levantados", value: formatKg(volumeKg) }] : []),
    ...(sets > 0 ? [{ label: "series", value: formatInt(sets) }] : []),
  ];

  const detail = (w: WeekMinutes) => {
    const g = goals.get(w.weekKey);
    if (!w.workouts) return "nada";
    // De una semana cortada se listan solo los días del período: "3 de 3 días" hablaría también de los de afuera.
    return g && !cutWeek(w.weekKey, period, today) ? `${weekTotal(g)} de ${goalDays(g.goal)}, ${workoutsLabel(w.workouts)}` : workoutsLabel(w.workouts);
  };

  return (
    <>
      <Card title={`${formatHours(minutes)} en total`}>
        <p className="text-ui-xs text-on-tone">
          {workoutsLabel(workouts)} {phrase}
        </p>
        {facts.length ? <Facts items={facts} /> : null}
        {weeks.length ? (
          <>
            <div role="img" aria-label={reading} className="stats-minutes mt-3.5">
              <i style={{ bottom: `${(average / max) * 100}%` }} />
              {weeks.map((w) => (
                <span key={w.weekKey} data-now={w.weekKey === current || undefined} style={{ height: `${(w.minutes / max) * 100}%` }} />
              ))}
            </div>
            <p className="mt-1.5 text-ui-xs text-on-tone">{reading}</p>
            <Button variant="secondary" fullWidth className="mt-3" onClick={() => setOpen(true)}>
              Ver semana por semana
            </Button>
          </>
        ) : null}
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title="Semana por semana">
        <p className="text-ui-sm text-fg-muted">Tocá una para verla en el historial.</p>
        <ul className="mt-2">
          {[...weeks].reverse().map((w) => (
            <ListRow
              key={w.weekKey}
              className="px-0"
              title={weekTitle(w.weekKey, current, cutWeek(w.weekKey, period, today))}
              detail={detail(w)}
              onClick={w.workouts ? () => closeSheetThen(() => showWeek(w.weekKey)) : undefined}
              trailing={w.workouts ? <span className="font-number text-ui-sm">{formatHours(w.minutes)}</span> : undefined}
            />
          ))}
        </ul>
      </Sheet>
    </>
  );
}
