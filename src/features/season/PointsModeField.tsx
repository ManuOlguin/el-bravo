import { useId } from "react";
import { SheetOption } from "@/src/components/ui";
import type { PointsVisibility } from "@/src/server/seasons/visibility-core";
import { POINTS_MODES } from "./points-modes";

/** `locked`: la temporada ya empezó. */
export function PointsModeField({ value, onChange, locked }: { value: PointsVisibility; onChange(v: PointsVisibility): void; locked: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 text-ui-sm font-semibold">
        Quién ve los puntos
      </p>
      <div className="-mx-3 grid grid-cols-1 gap-1">
        {POINTS_MODES.map((m) => (
          <SheetOption key={m.id} selected={value === m.id} detail={m.detail} disabled={locked} onClick={() => onChange(m.id)}>
            {m.name}
          </SheetOption>
        ))}
      </div>
      <p className="mt-2 text-ui-xs text-on-tone">{locked ? "Ya empezó: no se puede cambiar." : "No se puede cambiar una vez que empieza."}</p>
      {value === "all" ? null : <p className="mt-1.5 text-ui-xs text-on-tone">Es un juego, no un secreto: los puntos salen de las reglas y de lo que cada uno entrena, que se sigue viendo.</p>}
    </div>
  );
}
