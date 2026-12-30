"use client";

import { useState } from "react";
import { SearchInput, Sheet, SheetOption } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { COMMON_TIMEZONES, searchZones, zoneCity, zoneOffset } from "./timezones";

function Zones({ value, others, onPick }: { value: string; others: string[]; onPick(tz: string): void }) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  // Se dibuja recién al abrir, siempre en el teléfono: la diferencia horaria no pasa por el servidor.
  const [now] = useState(() => new Date());
  const option = (tz: string, label: string) => (
    <SheetOption key={tz} detail={zoneOffset(tz, now)} selected={tz === value} onClick={() => closeSheetThen(() => onPick(tz))}>
      {label}
    </SheetOption>
  );

  if (searching) {
    const found = searchZones(others, query);
    return (
      <>
        <SearchInput label="Buscar ciudad" placeholder="Tu ciudad" value={query} onChange={setQuery} autoFocus />
        <div className="mt-3 grid min-h-70 content-start gap-1">
          {found.map((tz) => option(tz, zoneCity(tz)))}
          {query.trim() && found.length === 0 ? (
            <p role="status" className="text-ui-sm text-fg-muted">
              No encontramos esa ciudad. Probá con una cercana.
            </p>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-ui-sm text-fg-muted">Define a qué hora termina tu día y tu semana.</p>
      <div className="mt-3 grid gap-1">
        {COMMON_TIMEZONES.some((t) => t.value === value) ? null : option(value, zoneCity(value))}
        {COMMON_TIMEZONES.map((t) => option(t.value, t.label))}
        <SheetOption detail="Buscá tu ciudad" onClick={() => setSearching(true)}>
          Otra
        </SheetOption>
      </div>
    </>
  );
}

/** Elegir la zona horaria: las comunes a la vista y el resto por ciudad. `onPick` llega con la hoja ya cerrada. */
export function TimezoneSheet({ open, onClose, value, others, onPick }: { open: boolean; onClose(): void; value: string; others: string[]; onPick(tz: string): void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Zona horaria">
      {open ? <Zones value={value} others={others} onPick={onPick} /> : null}
    </Sheet>
  );
}
