"use client";
import { useRef, useState } from "react";
import { Field, Icon, Input, Sheet, SheetOption, cn } from "@/src/components/ui";
import { CUSTOM_CATEGORY_MAX } from "@/src/schemas/workout";
import { OTHER_CATEGORY_SLUG } from "@/src/server/activities/category-label";
import { CategoryIcon } from "./CategoryIcon";
import { splitTiles } from "./category-tiles";
import type { CategoryOption } from "./types";

const tile =
  // El fondo y el canto van sobre el del módulo: sirve igual dentro de uno de color que en una hoja gris.
  "key relative flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-2 text-ui-xs font-semibold " +
  "[--key-edge:color-mix(in_srgb,var(--color-scrim)_45%,transparent)]";

/** Las actividades más usadas como baldosas (ya vienen ordenadas) "Otra" y, al final, "Más actividades" con el resto. "Otra" pide decir qué hiciste. */
export function CategoryPicker({
  categories,
  value,
  onChange,
  invalid,
  customName,
  onCustomNameChange,
  customNameError,
}: {
  categories: CategoryOption[];
  value: string | null;
  onChange(id: string): void;
  invalid?: boolean;
  /** Lo que se escribió para "Otra". */
  customName: string;
  onCustomNameChange(v: string): void;
  customNameError?: string;
}) {
  const [more, setMore] = useState(false);
  const { tiles: visible, more: rest } = splitTiles(categories, value);
  const field = useRef<HTMLDivElement>(null);
  const asksName = categories.find((c) => c.id === value)?.slug === OTHER_CATEGORY_SLUG;
  const choose = (c: CategoryOption) => {
    onChange(c.id);
    // El campo puede quedar fuera de la vista: el foco lleva hasta ahí.
    if (c.slug === OTHER_CATEGORY_SLUG) setTimeout(() => field.current?.querySelector("input")?.focus(), 60);
  };

  return (
    <>
      <div
        role="radiogroup"
        aria-label="Tipo de actividad"
        aria-invalid={invalid || undefined}
        className="grid grid-cols-[repeat(auto-fill,minmax(4.4rem,1fr))] gap-x-2 gap-y-2.5"
      >
        {visible.map((c) => {
          const selected = c.id === value;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={c.name}
              data-pressed={selected || undefined}
              onClick={() => choose(c)}
              className={cn(tile, selected ? "bg-well/60 font-bold" : "bg-fg/10")}
            >
              {selected && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] border-3 border-primary">
                  <span className="absolute top-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-primary text-on-primary">
                    <Icon name="check" size={13} />
                  </span>
                </span>
              )}
              <span className="text-green">
                <CategoryIcon slug={c.slug} />
              </span>
              <span className="w-full text-center leading-tight hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
            </button>
          );
        })}
        {rest.length > 0 && (
          <button type="button" aria-haspopup="dialog" onClick={() => setMore(true)} className={cn(tile, "bg-fg/10")}>
            <Icon name="plus" size={36} className="text-green" />
            <span className="w-full text-center leading-tight hyphens-auto [overflow-wrap:anywhere]">Más actividades</span>
          </button>
        )}
      </div>
      {asksName ? (
        <div ref={field} className="mt-3.5">
          <Field label="¿Qué hiciste?" htmlFor="custom-category" hint="Así se ve en tu actividad y tu historial." error={customNameError}>
            <Input value={customName} onChange={(e) => onCustomNameChange(e.target.value)} maxLength={CUSTOM_CATEGORY_MAX} placeholder="Por ejemplo, pádel" autoComplete="off" />
          </Field>
        </div>
      ) : null}
      <Sheet open={more} onClose={() => setMore(false)} title="Más actividades">
        <div className="grid gap-1">
          {rest.map((c) => (
            <SheetOption
              key={c.id}
              selected={c.id === value}
              onClick={() => {
                choose(c);
                setMore(false);
              }}
            >
              {c.name}
            </SheetOption>
          ))}
        </div>
      </Sheet>
    </>
  );
}
