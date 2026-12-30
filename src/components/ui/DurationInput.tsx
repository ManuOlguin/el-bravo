"use client";
import { NumberInput } from "./form";
import { Segmented } from "./Segmented";

const SHORTCUTS = [30, 45, 60, 90];

/** Minutos: cuatro atajos y el número a mano. Va adentro de un `Field`, como cualquier otro campo. */
export function DurationInput({
  value,
  onChange,
  label = "Duración",
  shortcuts = SHORTCUTS,
  min = 1,
  max,
  id,
  disabled,
  invalid,
  className,
  "aria-label": ariaLabel,
}: {
  value: number | null;
  onChange(minutes: number | null): void;
  /** Qué se cuenta: lo dicen los botones ("Duración: más"). */
  label?: string;
  shortcuts?: number[];
  min?: number;
  max?: number;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  /** Nombre del campo cuando no está en un `Field`. Sin esto usa `label`. */
  "aria-label"?: string;
}) {
  return (
    <div className={className}>
      <NumberInput
        value={value}
        onChange={onChange}
        stepper={label}
        step={5}
        min={min}
        max={max}
        suffix="min"
        placeholder="—"
        id={id}
        aria-label={ariaLabel}
        disabled={disabled}
        invalid={invalid}
      />
      <Segmented
        className="mt-2.5"
        label={`${label}, atajos en minutos`}
        options={shortcuts.map((m) => ({ id: String(m), label: String(m) }))}
        value={value === null ? null : String(value)}
        onChange={(m) => onChange(Number(m))}
        disabled={disabled}
      />
    </div>
  );
}
