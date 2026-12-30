"use client";
import { cn } from "./cn";

export type TabItem<T extends string = string> = { id: T; label: React.ReactNode };

/** Control segmentado. Si no entra en el ancho, scrollea horizontalmente. */
export function Tabs<T extends string = string>({
  tabs,
  value,
  onChange,
  className,
  "aria-label": ariaLabel,
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange(id: T): void;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div className={cn("no-scrollbar max-w-full overflow-x-auto", className)}>
      <div role="tablist" aria-label={ariaLabel} className="inline-flex min-w-full gap-1 rounded-key bg-well p-1">
        {tabs.map((t) => {
          const selected = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(t.id)}
              className={cn(
                "min-h-11 flex-1 shrink-0 rounded-[14px] px-3 text-ui-sm whitespace-nowrap transition-colors duration-100",
                // El contenedor recorta: el foco se dibuja hacia adentro.
                "focus-visible:-outline-offset-3",
                selected ? "bg-surface-3 font-bold text-fg" : "font-semibold text-fg-muted hover:text-fg"
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
