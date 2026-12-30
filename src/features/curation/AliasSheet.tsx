"use client";
import { useState } from "react";
import { SearchInput, Sheet, SheetOption } from "@/src/components/ui";
import { normalize } from "@/src/features/exercises/search";
import type { CatalogOption } from "./types";

type Props = {
  open: boolean;
  onClose(): void;
  catalog: CatalogOption[];
  /** El que propone la IA: va primero. */
  suggestedId: string | null;
  onPick(target: CatalogOption): void;
};

/** Elegir de qué ejercicio del catálogo es sinónimo el grupo. */
export function AliasSheet({ open, onClose, ...rest }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="¿Es sinónimo de cuál?">
      {open ? <Options {...rest} /> : null}
    </Sheet>
  );
}

function Options({ catalog, suggestedId, onPick }: Omit<Props, "open" | "onClose">) {
  const [query, setQuery] = useState("");
  const q = normalize(query);
  const list = catalog.filter((c) => normalize(c.name).includes(q)).sort((a, b) => Number(b.id === suggestedId) - Number(a.id === suggestedId));
  return (
    // Alto fijo: al escribir, la lista se achica y el campo no se mueve de lugar.
    <div className="min-h-[60dvh]">
      <SearchInput label="Buscar en el catálogo" placeholder="Buscar en el catálogo" value={query} onChange={setQuery} />
      <div className="-mx-3 mt-3">
        {list.map((c) => (
          <SheetOption key={c.id} detail={c.id === suggestedId ? "Lo sugiere la IA" : undefined} onClick={() => onPick(c)}>
            {c.name}
          </SheetOption>
        ))}
      </div>
      {list.length === 0 ? <p className="text-ui-sm text-fg-muted">No encontramos «{query.trim()}».</p> : null}
    </div>
  );
}
