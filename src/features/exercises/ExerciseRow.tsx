"use client";
import { cn, Icon } from "@/src/components/ui";
import { ExerciseInfoButton } from "./ExerciseInfoButton";
import { ExerciseThumb } from "./ExerciseThumb";
import { rowDetail } from "./picker-text";
import type { CatalogEntry } from "./types";

/** Fila del selector: foto, nombre, músculo y equipo, tilde si está elegido, y "?" a la derecha. */
export function ExerciseRow({
  exercise: e,
  selected,
  note,
  onSelect,
}: {
  exercise: CatalogEntry;
  selected: boolean;
  /** Reemplaza a músculo y equipo: que ya está en la lista. */
  note?: string;
  onSelect(exercise: CatalogEntry): void;
}) {
  return (
    <li className={cn("flex items-center rounded-2xl", selected ? "bg-well shadow-[inset_0_0_0_2.5px_var(--color-primary)]" : "bg-scrim/20")}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(e)}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-2.5 rounded-2xl py-1.5 pl-2 text-left active:bg-fg/8"
      >
        <ExerciseThumb mediaUrl={e.mediaUrl} groupKey={e.primaryGroupKey} className="h-[44px] w-[44px]" />
        <span className="min-w-0 flex-1">
          <span className="block text-ui-sm font-bold break-words">
            {e.name}
            {e.isMine ? <span className="ml-1.5 inline-block rounded-full bg-well px-2 align-middle text-ui-xs font-semibold">Mío</span> : null}
          </span>
          <span className="block text-ui-xs text-on-tone">{note ?? rowDetail(e)}</span>
        </span>
        {selected ? <Icon name="check" size={22} className="shrink-0 text-primary" /> : null}
      </button>
      <ExerciseInfoButton exerciseId={e.id} name={e.name} className="h-[48px] w-[48px]" />
    </li>
  );
}
