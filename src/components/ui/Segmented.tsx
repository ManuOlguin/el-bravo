"use client";
import { cn } from "./cn";
import { Chip } from "./Chip";

export type SegmentedOption<T extends string = string> = { id: T; label: React.ReactNode };

/** Opciones cortas y excluyentes, a la vista. Para cambiar de contenido en la misma pantalla se usa `Tabs`. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: {
  /** Qué se elige, para el lector de pantalla. */
  label: string;
  options: SegmentedOption<T>[];
  value: T | null;
  onChange(id: T): void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => (
        <Chip key={o.id} selected={o.id === value} disabled={disabled} onClick={() => onChange(o.id)}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}
