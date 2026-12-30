"use client";
import { useState } from "react";
import { Button, Card, ListRow, Sheet } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import type { WeekKey } from "@/src/lib/time";
import type { StatsRange } from "@/src/server/stats";
import { Facts } from "./Bars";
import { formatHours, formatInt, formatKg } from "./format";
import { goalDays } from "./headline";
import { RANGE_PHRASE } from "./range";
import { showWeek } from "./useMonthHistory";
import { averageMinutes, weekTitle, weekTotal, type GoalWeek, type WeekMinutes } from "./weeks";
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
  range,
  current,
}: {
  weeks: WeekMinutes[];
  goalWeeks: GoalWeek[];
  workouts: number;
  minutes: number;
  volumeKg: number;
  sets: number;
  range: StatsRange;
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
    return g ? `${weekTotal(g)} de ${goalDays(g.goal)}, ${workoutsLabel(w.workouts)}` : workoutsLabel(w.workouts);
  };

  return (
    <>
      <Card title={`${formatHours(minutes)} en total`}>
        <p className="text-ui-xs text-on-tone">
          {workoutsLabel(workouts)} {RANGE_PHRASE[range]}
        </p>
        {facts.length ? <Facts items={facts} /> : null}
        <div role="img" aria-label={reading} className="stats-minutes mt-3.5">
          <i style={{ bottom: `${(average / max) * 100}%` }} />
          {weeks.map((w) => (
            <span key={w.weekKey} style={{ height: `${(w.minutes / max) * 100}%` }} />
          ))}
        </div>
        <p className="mt-1.5 text-ui-xs text-on-tone">{reading}</p>
        <Button variant="secondary" fullWidth className="mt-3" onClick={() => setOpen(true)}>
          Ver semana por semana
        </Button>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title="Semana por semana">
        <p className="text-ui-sm text-fg-muted">Tocá una para verla en el historial.</p>
        <ul className="mt-2">
          {[...weeks].reverse().map((w) => (
            <ListRow
              key={w.weekKey}
              className="px-0"
              title={weekTitle(w.weekKey, current)}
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
