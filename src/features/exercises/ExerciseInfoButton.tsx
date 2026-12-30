"use client";
import { useState } from "react";
import { cn } from "@/src/components/ui";
import { ExerciseInfoSheet, InfoMark } from "./ExerciseInfoSheet";

/** Botón "?" que abre cómo se hace el ejercicio. Se toca en 44 px; el círculo se ve chico. */
export function ExerciseInfoButton({ exerciseId, name, className }: { exerciseId: string; name?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Cómo se hace ${name ?? "este ejercicio"}`}
        title="Cómo se hace"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl transition-colors active:bg-fg/12", className)}
      >
        <InfoMark />
      </button>
      <ExerciseInfoSheet exerciseId={exerciseId} name={name} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
