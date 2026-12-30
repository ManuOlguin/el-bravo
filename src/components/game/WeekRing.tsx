import type { Who } from "@/src/components/ui";
import { Face } from "./Face";
import { weekTicksLabel } from "./week";

/** La cara con su semana alrededor: un tramo por día del objetivo. Cumplida, el anillo entero; sin objetivo, vacío. */
export function WeekRing({ who, days, of, size = 48 }: { who: Who; days: number; of: number; size?: number }) {
  const side = size + 14;
  const r = size / 2 + 4.5;
  const turn = 2 * Math.PI * r;
  const arc = turn / of;
  const gap = 9;
  const circle = { cx: side / 2, cy: side / 2, r, className: "game-arc" };
  return (
    <span role="img" aria-label={weekTicksLabel(days, of)} className="game-ring" style={{ width: side, height: side }}>
      <svg viewBox={`0 0 ${side} ${side}`} className="absolute inset-0 size-full -rotate-90">
        {of <= 0 || days >= of ? (
          <circle {...circle} data-done={of > 0 || undefined} />
        ) : (
          Array.from({ length: of }, (_, i) => (
            <circle key={i} {...circle} data-done={i < days || undefined} strokeDasharray={`${arc - gap} ${turn - arc + gap}`} strokeDashoffset={-(i * arc + gap / 2)} />
          ))
        )}
      </svg>
      <Face who={who} size={size} round />
    </span>
  );
}
