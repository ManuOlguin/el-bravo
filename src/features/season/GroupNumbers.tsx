import { plural } from "@/src/lib/plural";
import { formatHours, WEEKDAY_NAMES, weekLabel } from "./format";
import type { SeasonStats } from "./results-data";

const NUMBER = new Intl.NumberFormat("es-AR");

/** Seis cifras del grupo entero. */
export function GroupNumbers({ stats }: { stats: SeasonStats }) {
  const { topCategory, topWeekday, bestWeek } = stats;
  const cells: { label: string; value: string; hint?: string; text?: boolean }[] = [
    { label: "Días entrenados", value: NUMBER.format(stats.daysTrained), hint: `entre ${plural(stats.participants, "persona", "personas")}` },
    { label: "Entrenamientos", value: NUMBER.format(stats.activities) },
    { label: "Horas", value: formatHours(stats.minutes), hint: "entrenadas en total" },
    { label: "La más popular", value: topCategory?.name ?? "—", hint: topCategory ? plural(topCategory.count, "entrenamiento", "entrenamientos") : undefined, text: true },
    { label: "Día más activo", value: topWeekday ? WEEKDAY_NAMES[topWeekday.index] : "—", hint: topWeekday ? plural(topWeekday.days, "día entrenado", "días entrenados") : undefined, text: true },
    { label: "Mejor semana", value: bestWeek ? String(bestWeek.days) : "—", hint: bestWeek ? `${bestWeek.days === 1 ? "día entrenado" : "días entrenados"} la ${weekLabel(bestWeek.weekKey)}` : undefined },
  ];
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2">
      {cells.map((c) => (
        <div key={c.label} className="flex min-w-0 flex-col rounded-card bg-surface-1 p-3">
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
