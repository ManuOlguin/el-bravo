"use client";
import { useState } from "react";
import { IconButton, Sheet } from "@/src/components/ui";
import { SetHistoryList } from "./SetHistoryList";

/** Botón que abre las últimas veces que se hizo ESTA serie de ESTA rutina. Los datos se piden al abrir. */
export function SetHistoryButton({
  routineSetId,
  name,
  spoken,
  exerciseName,
}: {
  routineSetId: string;
  /** "Serie 1" o "Calentamiento". */
  name: string;
  /** "de la serie 1", "del calentamiento". */
  spoken: string;
  exerciseName: string;
}) {
  const [open, setOpen] = useState(false);
  // El diálogo se monta recién con el primer toque: una rutina puede tener decenas de series.
  const [mounted, setMounted] = useState(false);

  return (
    <>
      <IconButton
        icon="stats"
        label={`Historial ${spoken} de ${exerciseName}`}
        aria-haspopup="dialog"
        className="h-[44px] min-h-0 w-[44px] min-w-0"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      />
      {mounted && (
        <Sheet open={open} onClose={() => setOpen(false)} title={`${exerciseName} · ${name}`}>
          {open ? <SetHistoryList routineSetId={routineSetId} /> : null}
        </Sheet>
      )}
    </>
  );
}
