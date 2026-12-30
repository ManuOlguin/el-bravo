import type { WeekMark } from "./types";
import { weekStripLabel } from "./week";
import "./game.css";

/** Las semanas de la temporada de una persona. `weeks` sale de `weekMarks` o de las celdas de la tabla final. */
export function WeekStrip({ weeks }: { weeks: WeekMark[] }) {
  return (
    <span role="img" aria-label={weekStripLabel(weeks)} className="flex flex-wrap gap-[4px] py-[4px]">
      {weeks.map((mark, i) => (
        <span key={i} className="game-week" data-mark={mark} />
      ))}
    </span>
  );
}

const LEGEND = [["met", "Cumplida"], ["missed", "No cumplida"], ["current", "En curso"]] as const;

/** Qué quiere decir cada marca. Una vez por tabla. */
export function WeekStripLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px] text-ui-xs text-fg-muted">
      {LEGEND.map(([mark, text]) => (
        <span key={mark} className="flex items-center gap-[6px]">
          <span aria-hidden className="game-week" data-mark={mark} />
          {text}
        </span>
      ))}
    </p>
  );
}
