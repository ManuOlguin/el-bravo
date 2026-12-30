"use client";
import { useId } from "react";
import { Field, Select } from "@/src/components/ui";
import { MuscleOptions } from "./MuscleOptions";
import type { CatalogMuscle } from "./types";

/** El músculo principal de un ejercicio: con uno alcanza. */
export function MainMuscleField({
  value,
  onChange,
  muscles,
  error,
}: {
  value: string | null;
  onChange(id: string): void;
  muscles: CatalogMuscle[];
  error?: string | null;
}) {
  return (
    <Field label="Músculo principal" htmlFor={useId()} error={error}>
      <Select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {/* Deshabilitada: el índice 0 no se elige, y elegido uno no se vuelve a "ninguno". */}
        <option value="" disabled>
          Elegí uno
        </option>
        <MuscleOptions muscles={muscles} />
      </Select>
    </Field>
  );
}
