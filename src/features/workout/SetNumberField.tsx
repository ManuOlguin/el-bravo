"use client";
import { useState } from "react";
import { cn } from "@/src/components/ui";
import { parseSetNumber, showSetNumber } from "./set-number";

/**
 * Campo de kilos, repeticiones o segundos. Al tocarlo se selecciona todo: escribir reemplaza lo que había en vez de
 * agregarse al final ("36" y "80" daba "3806").
 */
export function SetNumberField({
  label,
  value,
  placeholder,
  decimals = false,
  invalid,
  inputRef,
  className,
  onChange,
}: {
  label: string;
  value: number | null;
  /** Lo de la vez pasada: se ve apagado y no es un valor cargado. */
  placeholder?: number | null;
  decimals?: boolean;
  invalid?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  className?: string;
  onChange(value: number | null): void;
}) {
  /** Lo que se está escribiendo ("62,"): solo mientras el campo tiene el foco. */
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (showSetNumber(value));
  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      enterKeyHint="done"
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={shown}
      placeholder={showSetNumber(placeholder ?? null)}
      onFocus={(e) => e.currentTarget.select()}
      // Safari suelta la selección al levantar el dedo.
      onMouseUp={(e) => e.preventDefault()}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onChange={(e) => {
        const next = parseSetNumber(e.target.value, decimals);
        if (next === undefined) return;
        setText(e.target.value);
        onChange(next);
      }}
      className={cn("min-h-11 w-full min-w-0 text-center font-number", className)}
    />
  );
}
