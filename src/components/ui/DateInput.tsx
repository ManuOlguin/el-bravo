"use client";
import { useId, useState } from "react";
import { cn } from "./cn";
import { Input } from "./form";
import { Segmented } from "./Segmented";

type Choice = "today" | "yesterday" | "other";

/** Qué opción está elegida. `picking` es haber tocado "Otro día" sin cambiar todavía la fecha. */
export function dateChoice(value: string, today: string, yesterday: string, picking: boolean): Choice {
  if (picking) return "other";
  return value === today ? "today" : value === yesterday ? "yesterday" : "other";
}

/** Fecha de algo que ya pasó: hoy y ayer a un toque; otro día, con el calendario del teléfono. Nunca una futura. "AAAA-MM-DD". */
export function DateInput({
  label,
  today,
  yesterday,
  min,
  value,
  onChange,
  error,
  className,
}: {
  label: string;
  /** Fechas locales de la persona (`src/lib/time`), no del servidor. */
  today: string;
  yesterday: string;
  min?: string;
  value: string;
  onChange(date: string): void;
  error?: string | null;
  className?: string;
}) {
  const id = useId();
  const [picking, setPicking] = useState(false);
  const choice = dateChoice(value, today, yesterday, picking);
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <p aria-hidden="true" className="text-ui-sm font-semibold">
        {label}
      </p>
      <Segmented<Choice>
        label={label}
        value={choice}
        onChange={(c) => {
          setPicking(c === "other");
          if (c !== "other") onChange(c === "today" ? today : yesterday);
        }}
        options={[
          { id: "today", label: "Hoy" },
          { id: "yesterday", label: "Ayer" },
          { id: "other", label: "Otro día" },
        ]}
      />
      {choice === "other" ? (
        <Input
          type="date"
          aria-label="Qué día"
          min={min}
          max={today}
          value={value}
          invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            // Borrar la fecha en el calendario del teléfono manda "": se queda la que estaba.
            if (e.target.value) onChange(e.target.value);
          }}
        />
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-ui-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
