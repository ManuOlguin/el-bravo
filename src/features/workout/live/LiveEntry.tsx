"use client";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { isResumable } from "../live-session";
import { LiveWorkoutScreen } from "../LiveWorkoutScreen";
import { draftSummary } from "../state";
import type { CategoryOption, NotesLog } from "../types";
import { useDraftOwner } from "../draft-owner";
import { draftKey, readDraft } from "../useDraftPersistence";

/**
 * Entrada al entrenamiento en vivo. `routine: null`: la rutina se borró. Si hay un entrenamiento a medias en este
 * teléfono se sigue con él (el borrador tiene todo); si no, la página no existe. Si se borra con la pantalla abierta,
 * sigue la que estaba: guardar vuelve a pedir la página, y no tiene que llevarse el festejo.
 */
export function LiveEntry({ id, routine, ...rest }: { id: string; routine: RoutineForEditor | null; categories: CategoryOption[]; notesLog?: NotesLog; tz: string }) {
  const owner = useDraftOwner();
  const [entered, setEntered] = useState<RoutineForEditor | null | undefined>(routine ?? undefined);

  useEffect(() => {
    if (entered !== undefined) return;
    const stored = readDraft(draftKey("live", id), owner)?.draft;
    const open = stored && isResumable(stored, Date.now(), draftSummary(stored).setsDone);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage no existe en el servidor: se lee al montar
    setEntered(open ? { id, name: stored.routineName || "Entrenamiento", notes: null, exercises: [] } : null);
  }, [entered, id, owner]);

  const current = routine ?? entered;
  if (current === undefined) return null;
  if (current === null) notFound();
  return <LiveWorkoutScreen liveId={id} routine={current} {...rest} />;
}
