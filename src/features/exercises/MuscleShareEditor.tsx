"use client";
import { cn, IconButton, Select } from "@/src/components/ui";
import { isValidShare, SHARE_STEP, splitEvenly, sumShare } from "./muscle-share";
import { MuscleOptions } from "./MuscleOptions";
import type { CatalogMuscle } from "./types";

export type MuscleShare = { muscleId: string; percentage: number };

/** En px: con la letra grande crece el número, no el botón. */
const sideButton = "h-[48px] w-[44px] min-h-[44px] min-w-[44px]";

/** Cuánto trabaja cada músculo. Al sumar o quitar uno se reparte en partes iguales; cada uno se ajusta de 5 en 5. */
export function MuscleShareEditor({
  value,
  onChange,
  muscles,
  error,
  id = "muscles",
}: {
  value: MuscleShare[];
  onChange(next: MuscleShare[]): void;
  muscles: CatalogMuscle[];
  error?: string | null;
  id?: string;
}) {
  const values = value.map((v) => v.percentage);
  const sum = sumShare(values);
  const valid = isValidShare(values);
  const available = muscles.filter((m) => !value.some((v) => v.muscleId === m.id));
  const evenly = (ids: string[]) => {
    const ps = splitEvenly(ids.length);
    onChange(ids.map((muscleId, i) => ({ muscleId, percentage: ps[i] })));
  };
  const ids = value.map((v) => v.muscleId);

  return (
    <div id={id} className="grid grid-cols-1 gap-2">
      {value.length > 0 ? (
        <div>
          <ul className="grid grid-cols-1 gap-1.5">
            {value.map((v) => {
              const name = muscles.find((m) => m.id === v.muscleId)?.name ?? "?";
              const move = (d: number) =>
                onChange(value.map((x) => (x.muscleId === v.muscleId ? { ...x, percentage: Math.min(100, Math.max(SHARE_STEP, x.percentage + d)) } : x)));
              return (
                <li key={v.muscleId} className="flex flex-wrap items-center justify-end gap-x-1 rounded-[14px] bg-well pl-3.5">
                  <span className="min-w-min flex-1 py-2 text-ui-sm font-bold break-words">{name}</span>
                  <span className="flex items-center">
                    <IconButton className={sideButton} icon="minus" label={`Menos ${name}`} disabled={v.percentage <= SHARE_STEP} onClick={() => move(-SHARE_STEP)} />
                    <span className="min-w-[3rem] text-center font-number text-[min(1.125rem,7vw)]">{v.percentage}%</span>
                    <IconButton className={sideButton} icon="plus" label={`Más ${name}`} disabled={v.percentage >= 100} onClick={() => move(SHARE_STEP)} />
                    <IconButton className={sideButton} icon="close" label={`Quitar ${name}`} onClick={() => evenly(ids.filter((x) => x !== v.muscleId))} />
                  </span>
                </li>
              );
            })}
          </ul>
          <p role="status" className={cn("mt-1.5 text-ui-xs", valid ? "text-on-tone" : "font-semibold text-danger-text")}>
            Suma: {sum}%{sum === 100 ? "" : " (tiene que dar 100%)"}
          </p>
        </div>
      ) : null}
      {available.length > 0 ? (
        <Select id={`${id}-add`} aria-label="Agregar músculo" value="" invalid={!!error && !valid} onChange={(e) => e.target.value && evenly([...ids, e.target.value])}>
          <option value="">Músculo</option>
          <MuscleOptions muscles={available} />
        </Select>
      ) : null}
    </div>
  );
}
