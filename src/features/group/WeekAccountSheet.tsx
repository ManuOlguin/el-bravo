"use client";

import { WeekDays, weekDaysView } from "@/src/components/game";
import { Sheet } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import type { MyWeek } from "./page-data";

function goalPhrase(week: MyWeek): string {
  const left = week.target - week.daysTrained;
  if (left <= 0) return "¡Objetivo cumplido!";
  return left === 1 ? "Te falta 1 día para el objetivo" : `Te faltan ${left} días para el objetivo`;
}

/** De dónde sale cada punto de tu semana. */
export function WeekAccountSheet({ open, onClose, week, today, weeksMet }: { open: boolean; onClose(): void; week: MyWeek; today: string; weeksMet: number }) {
  // Se marcan los días que suman; por qué otro no sumó lo dice su línea.
  const days = weekDaysView(week.days.map((d) => ({ date: d.date, count: d.counted ? d.count : 0 })), today);
  return (
    <Sheet open={open} onClose={onClose} title="Tus puntos de la semana">
      <p className="text-ui-sm font-semibold">{goalPhrase(week)}</p>
      <WeekDays days={days} className="mt-3.5" />
      {week.lines.length ? (
        <ul className="mt-4 grid grid-cols-1 gap-2">
          {week.lines.map((l, i) => (
            <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-1 p-3">
              <span className="min-w-0 text-ui-sm break-words">
                {l.label}
                {l.note ? <span className="block text-ui-xs text-fg-muted">{l.note}</span> : null}
              </span>
              <span className={l.points ? "shrink-0 font-number text-ui-md" : "shrink-0 font-number text-ui-md text-fg-muted"}>{l.points > 0 ? `+${l.points}` : l.points}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-ui-sm text-fg-muted">Todavía no entrenaste esta semana.</p>
      )}
      {week.sum ? <p className="mt-3.5 text-right font-number text-ui-md">{week.sum}</p> : null}
      {weeksMet ? <p className="mt-2.5 text-ui-sm text-fg-muted">{plural(weeksMet, "semana cumplida", "semanas cumplidas")} en esta temporada</p> : null}
    </Sheet>
  );
}
