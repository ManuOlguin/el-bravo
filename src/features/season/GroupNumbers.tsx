import { groupCells, type SeasonStats } from "./group-stats";

/** Seis cifras del grupo entero. */
export function GroupNumbers({ stats }: { stats: SeasonStats }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2">
      {groupCells(stats).map((c) => (
        <div key={c.key} className="flex min-w-0 flex-col rounded-card bg-surface-1 p-3">
          <dt className="text-ui-xs text-fg-muted">{c.label}</dt>
          <dd>
            <span className={c.text ? "block font-title text-ui-md break-words first-letter:uppercase" : "block font-number text-ui-lg"}>{c.value}</span>
            {c.hint ? <span className="block text-ui-xs text-fg-muted">{c.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
