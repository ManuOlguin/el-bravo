import { cn, Icon } from "@/src/components/ui";
import { dayLabel, type DayView } from "./week";
import "./game.css";

/** Los siete días. `days` sale de `weekDaysView`. */
export function WeekDays({ days, className }: { days: DayView[]; className?: string }) {
  return (
    <ol aria-label="Días de la semana" className={cn("flex", className)}>
      {days.map((d) => {
        const done = d.state === "trained" || d.state === "today-done";
        const today = d.state === "today" || d.state === "today-done";
        return (
          <li key={d.name} aria-label={dayLabel(d)} className="flex min-w-0 flex-1 flex-col items-center gap-[6px]">
            <span aria-hidden className="game-day" data-state={d.state}>
              {done ? <Icon name="check" size={22} /> : null}
              {(d.count ?? 0) > 1 ? <span className="game-day-count">{d.count}</span> : null}
            </span>
            <span aria-hidden className={cn("game-day-letter", done || today ? "font-bold" : "text-on-tone")}>
              {today ? "Hoy" : d.letter}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
