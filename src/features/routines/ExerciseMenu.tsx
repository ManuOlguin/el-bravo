"use client";
import { useState } from "react";
import { IconButton, Sheet, SheetOption } from "@/src/components/ui";
import { ExerciseInfoBody } from "@/src/features/exercises";
import { plural } from "@/src/lib/plural";
import { NotesLogList } from "@/src/features/workout/NotesLogList";
import type { NoteEntry } from "@/src/features/workout/types";

type View = "menu" | "info" | "notes";

/** El ⋯ de un ejercicio en el detalle. Es siempre la misma `Sheet`: elegir una opción cambia lo de adentro. */
export function ExerciseMenu({ exerciseId, name, notes }: { exerciseId: string; name: string; /** Vacío si la rutina no es tuya. */ notes: NoteEntry[] }) {
  const [view, setView] = useState<View | null>(null);
  return (
    <>
      <IconButton icon="more" label={`Opciones de ${name}`} aria-haspopup="dialog" onClick={() => setView("menu")} className="-mr-2" />
      <Sheet open={view !== null} onClose={() => setView(null)} title={view === "notes" ? `Notas · ${name}` : name}>
        {view === "menu" ? (
          <div className="-mx-3">
            <SheetOption onClick={() => setView("info")}>Cómo se hace</SheetOption>
            {notes.length > 0 ? (
              <SheetOption detail={plural(notes.length, "nota", "notas")} onClick={() => setView("notes")}>
                Notas anteriores
              </SheetOption>
            ) : null}
          </div>
        ) : view === "info" ? (
          <ExerciseInfoBody exerciseId={exerciseId} />
        ) : view === "notes" ? (
          <NotesLogList entries={notes} />
        ) : null}
      </Sheet>
    </>
  );
}
