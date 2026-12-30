"use client";
import { useState } from "react";
import { LinkButton, Sheet, SheetOption } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { plural } from "@/src/lib/plural";
import { agoText } from "../format";
import type { RoutineOption } from "../types";

/** De dónde salen los ejercicios: a mano o de una rutina. Se suman a los que ya están. */
export function LoadExercisesSheet({
  open,
  onClose,
  routines,
  today,
  onPickRoutine,
  onPickByHand,
}: {
  open: boolean;
  onClose(): void;
  routines: RoutineOption[];
  today: string;
  onPickRoutine(id: string): Promise<void>;
  onPickByHand(): void;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const pick = async (id: string) => {
    setLoading(id);
    await onPickRoutine(id);
    setLoading(null);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Cargar ejercicios">
      <div className="-mx-2">
        <SheetOption detail="Elegís los ejercicios uno por uno" disabled={loading !== null} onClick={() => closeSheetThen(onPickByHand)}>
          Elegir a mano
        </SheetOption>
        <h3 className="mx-3 mt-3 border-t border-fg/10 pt-3 pb-1 text-ui-xs font-semibold text-fg-muted">Tus rutinas</h3>
        {routines.length > 0 ? (
          routines.map((r) => (
            <SheetOption
              key={r.id}
              disabled={loading !== null}
              detail={loading === r.id ? "Cargando…" : [plural(r.exerciseCount, "ejercicio", "ejercicios"), ...(r.lastUsedAt ? [agoText(r.lastUsedAt, today)] : [])].join(" · ")}
              onClick={() => void pick(r.id)}
            >
              {r.name}
            </SheetOption>
          ))
        ) : (
          <div className="mx-3">
            <p className="text-ui-sm text-fg-muted">Armá una rutina con tus ejercicios y pesos, y la próxima vez la cargás con un toque.</p>
            <LinkButton href="/routines/new" variant="secondary" fullWidth className="mt-3">
              Crear rutina
            </LinkButton>
          </div>
        )}
      </div>
    </Sheet>
  );
}
