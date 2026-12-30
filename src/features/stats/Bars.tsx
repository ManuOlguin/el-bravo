import { Icon } from "@/src/components/ui";
import "./stats.css";

export type BarRow = { key: string; name: string; value: number; display: string; note?: string };

/** Barras acostadas: nombre, cuánto y la barra. Con `onPick`, cada fila se toca. */
export function Bars({ label, rows, onPick }: { label: string; rows: BarRow[]; onPick?(key: string): void }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={label} className="mt-2.5 grid gap-2">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap justify-between gap-x-2.5 text-ui-sm">
                <span className="min-w-0 break-words">
                  <b>{r.name}</b>
                  {r.note ? <span className="ml-1.5 text-ui-xs text-on-tone">{r.note}</span> : null}
                </span>
                <span className="font-semibold">{r.display}</span>
              </span>
              <span aria-hidden className="stats-track">
                {r.value > 0 ? <span style={{ width: `${(r.value / max) * 100}%` }} /> : null}
              </span>
            </span>
            {onPick ? <Icon name="chevron-right" size={16} className="shrink-0 text-on-tone" /> : null}
          </>
        );
        return (
          <li key={r.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(r.key)} className="flex min-h-12 w-full items-center gap-2.5 text-left">
                {inner}
              </button>
            ) : (
              <span className="flex min-h-9 items-center">{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Pares "cuánto" y "qué", de a dos por fila. */
export function Facts({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-3 gap-y-3.5">
      {items.map((i) => (
        <div key={i.label} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-ui-xs text-on-tone">{i.label}</dt>
          <dd className="font-number text-ui-md break-words">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
