"use client";

import { cn } from "@/src/components/ui";
import type { GoalState } from "@/src/server/stats/goal";
import { daysPerWeek, waitsForMonday } from "./goal-text";

/** De uno a siete días. Son radios de verdad: con el teclado se eligen con las flechas. */
export function GoalPicker({ value, onChange }: { value: number; onChange(n: number): void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <label
          key={n}
          className={cn(
            "relative grid min-h-14 cursor-pointer place-items-center rounded-key font-number text-ui-lg has-focus-visible:ring-2 has-focus-visible:ring-fg",
            n === value ? "bg-fg text-bg" : "bg-fg/10 active:bg-fg/20"
          )}
        >
          <input
            type="radio"
            name="weeklyGoal"
            value={n}
            checked={n === value}
            onChange={() => onChange(n)}
            aria-label={daysPerWeek(n)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          <span aria-hidden>{n}</span>
        </label>
      ))}
    </div>
  );
}

/** Solo cuando lo elegido va a esperar al lunes. La región existe siempre: así el lector de pantalla la anuncia. */
export function GoalNote({ value, goal }: { value: number; goal: GoalState }) {
  const waits = waitsForMonday(value, goal);
  return (
    <p role="status" className={waits ? "mt-2.5 text-ui-sm font-semibold" : "sr-only"}>
      {waits ? "Vale desde el lunes. Esta semana y las anteriores quedan como fueron." : ""}
    </p>
  );
}
