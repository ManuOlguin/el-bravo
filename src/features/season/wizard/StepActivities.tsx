"use client";

import { useState } from "react";
import { Chip, Field, NumberInput, Segmented } from "@/src/components/ui";
import { formatWeight } from "../format";
import { activePreset, applyPreset, PRESETS, WEIGHT_MAX, WEIGHT_MIN, WEIGHT_STEP, type CategoryDraft, type CategoryOption, type PresetId } from "../season-form-state";
import { Fold } from "./Fold";
import type { StepProps } from "./types";
import { weightEntry } from "./weight-entry";

const minutesOf = (weight: number) => String(Math.round(30 * weight * 10) / 10).replace(".", ",");

/** En cada cambio se guarda el peso ajustado. Mientras lo escrito no sea eso, el campo lo avisa; al salir muestra el ajustado. */
function WeightField({ category, weight, onChange }: { category: CategoryOption; weight: number; onChange(weight: number): void }) {
  /** Lo escrito, mientras difiera de lo que se guarda. */
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const note = typed === undefined ? null : weightEntry(typed).note;
  return (
    <div onBlur={() => setTyped(undefined)}>
      <Field label={category.name} htmlFor={`weight-${category.id}`} hint={note ?? (weight === 1 ? undefined : `30 min cuentan como ${minutesOf(weight)} min`)}>
        <NumberInput
          stepper={category.name}
          aria-label={`Peso de ${category.name}`}
          value={typed === undefined ? weight : typed}
          onChange={(v) => {
            const entry = weightEntry(v);
            setTyped(entry.note ? v : undefined);
            onChange(entry.weight);
          }}
          min={WEIGHT_MIN}
          max={WEIGHT_MAX}
          step={WEIGHT_STEP}
          suffix="×"
        />
      </Field>
    </div>
  );
}

export function StepActivities({ state, errors, onChange, categories }: StepProps & { categories: CategoryOption[] }) {
  const counted = categories.filter((c) => state.categories[c.id]?.enabled);
  const set = (id: string, patch: Partial<CategoryDraft>) => onChange({ ...state, categories: { ...state.categories, [id]: { ...state.categories[id], ...patch } } });
  return (
    <>
      <Segmented<PresetId> className="[&>button]:max-w-full [&>button]:whitespace-normal [&_svg]:shrink-0" label="Atajos" options={PRESETS} value={activePreset(state, categories)} onChange={(id) => onChange(applyPreset(state, id, categories))} />
      <p className="text-ui-sm text-on-tone">
        Cuentan {counted.length} de {categories.length}. Tocá para sacar o sumar.
      </p>
      <div role="group" aria-label="Actividades que cuentan" className="flex flex-wrap gap-2">
        {categories.map((c) => {
          const d = state.categories[c.id];
          return (
            <Chip key={c.id} selected={d.enabled} onClick={() => set(c.id, { enabled: !d.enabled })} className="max-w-full whitespace-normal [&_svg]:shrink-0">
              {c.name}
              {d.enabled && d.weight !== 1 ? ` ${formatWeight(d.weight)}` : ""}
            </Chip>
          );
        })}
      </div>
      {errors.categories ? (
        <p role="alert" tabIndex={-1} className="text-ui-sm text-danger-text">
          {errors.categories}
        </p>
      ) : null}
      {counted.length ? (
        <Fold title="Cambiar cuánto vale cada una">
          <p className="mb-2.5 text-ui-xs text-on-tone">De ×0,25 a ×2: multiplica sus minutos.</p>
          <div className="grid grid-cols-1 gap-3">
            {counted.map((c) => (
              <WeightField key={c.id} category={c} weight={state.categories[c.id].weight} onChange={(weight) => set(c.id, { weight })} />
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}
