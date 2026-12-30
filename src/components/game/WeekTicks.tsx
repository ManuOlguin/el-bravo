import { weekTicksLabel } from "./week";
import "./game.css";

/** Los días de alguien esta semana, en rayitas llenas y vacías. */
export function WeekTicks({ days, of }: { days: number; of: number }) {
  return (
    <span role="img" aria-label={weekTicksLabel(days, of)} className="flex items-center gap-[4px] py-[6px]">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className="game-tick" data-done={i < days || undefined} />
      ))}
    </span>
  );
}
