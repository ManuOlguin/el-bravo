"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BottomSlot, useTaskScreen } from "@/src/components/shell/BottomStack";
import { Button, Card, Icon, InlineNotice, toast } from "@/src/components/ui";
import { MAX_ACTIVITY_PHOTOS, PhotoUploader, uploadPendingPhotos } from "@/src/features/media";
import { useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
import { failedPhotosText, getFailedPhotos, setFailedPhotos, subscribeFailedPhotos } from "../failed-photos";
import { changesSummary } from "../routine-changes";
import type { WorkoutRoutineChanges } from "../server/routine-changes";
import { WorkoutNoteRows } from "../notes/WorkoutNoteRows";
import { WorkoutNotesEditor, type NotesValue } from "../notes/WorkoutNotesEditor";
import { RoutineChangesSheet } from "./RoutineChangesSheet";
import { SaveAsRoutine } from "./SaveAsRoutine";

const NONE: File[] = [];

/**
 * La franja del entrenamiento recién guardado: la foto que no subió, quién lo ve, sumar una foto, las notas y lo que cambió en la
 * rutina, o guardarlo como una si no salió de ninguna. Está solo en ese momento. No pide permiso de notificaciones.
 */
export function JustSaved({ activityId, audience, photoCount, notes, routine: initialRoutine, newRoutineName }: { activityId: string; /** "Lo ven Flor, Nacho y 7 más." */ audience: string | null; photoCount: number; notes: NotesValue & { title: string }; routine: WorkoutRoutineChanges | null; /** Sin rutina: el nombre que se propone para guardarlo como una. */ newRoutineName: string | null }) {
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const failed = useSyncExternalStore(subscribeFailedPhotos, () => getFailedPhotos(activityId), () => NONE);
  const [retrying, setRetrying] = useState(false);
  /** Los cambios de ahora, si la rutina cambió mientras se miraban. */
  const [fresh, setFresh] = useState<WorkoutRoutineChanges | null>(null);
  const routine = fresh ?? initialRoutine;
  const [reviewing, setReviewing] = useState(false);
  const [writing, setWriting] = useState(false);
  const [decided, setDecided] = useState<"saved" | "kept" | null>(null);
  useTaskScreen(true);
  // Atrás no vuelve a la rutina ni al formulario: ya está guardado. No pregunta nada, sale a Inicio; recargar o cerrar tampoco pregunta.
  useLeaveGuard(true, () => leaveTo("/home"), { unload: false });

  const retry = async () => {
    setRetrying(true);
    const { failed: still } = await uploadPendingPhotos(activityId, failed);
    setRetrying(false);
    if (still.length < failed.length) router.refresh();
    if (still.length === 0) toast.success(failed.length === 1 ? "La foto subió." : "Las fotos subieron.");
    setFailedPhotos(activityId, still);
  };

  const room = MAX_ACTIVITY_PHOTOS - photoCount - failed.length;
  const showRoutine = routine && (decided === "saved" || (decided === null && routine.changes.length > 0));

  const written = notes.publicNote !== null || notes.privateNote !== null;
  const photo = (label: string) =>
    room > 0 ? <PhotoUploader target={{ kind: "activity", activityId }} multiple max={room} label={label} onUploaded={() => router.refresh()} className="flex flex-col [&>button]:w-full [&>button]:mb-edge! [&>button]:flex-1 [&>button]:px-2" /> : null;

  return (
    <>
      <Card as="section" label="Recién guardado" className="grid grid-cols-1 gap-2.5">
        {failed.length > 0 && (
          <InlineNotice
            kind="danger"
            action={
              <Button variant="secondary" size="sm" pending={retrying} onClick={() => void retry()}>
                Reintentar
              </Button>
            }
          >
            {failedPhotosText(failed.length)} El entrenamiento está guardado.
          </InlineNotice>
        )}
        {written ? (
          <>
            <WorkoutNoteRows activityId={activityId} title={notes.title} publicNote={notes.publicNote} privateNote={notes.privateNote} audience={audience} />
            {photo("Sumar una foto")}
          </>
        ) : (
          <>
            {audience && <p className="text-ui-sm break-words text-fg-muted">{audience}</p>}
            {/* Dos teclas iguales. Mientras sube una foto, sus miniaturas ocupan todo el renglón y la tecla de la nota baja; con letra grande también. */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(7.5rem,100%),1fr))] gap-2.5 has-[.grid]:grid-cols-1">
              {photo("Sumar foto")}
              <Button variant="secondary" icon="pencil" fullWidth className="px-2" onClick={() => setWriting(true)}>
                Escribir nota
              </Button>
            </div>
          </>
        )}
        {showRoutine && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 border-t border-fg/20 pt-1.5">
            <p className="min-w-[min(9rem,100%)] flex-1 text-ui-sm font-semibold break-words">
              {decided === "saved" ? `Tu rutina ${routine.routineName} quedó actualizada.` : `Tu rutina ${routine.routineName}: ${changesSummary(routine.changes)}.`}
            </p>
            {decided === "saved" ? (
              <Link href={`/routines/${routine.routineId}`} className="flex min-h-11 items-center gap-1 px-3.5 text-ui-sm font-bold text-on-tone">
                Ver
                <Icon name="chevron-right" size={16} />
              </Link>
            ) : (
              <Button variant="plain" size="sm" onClick={() => setReviewing(true)}>
                Revisar
              </Button>
            )}
          </div>
        )}
        {newRoutineName && <SaveAsRoutine activityId={activityId} defaultName={newRoutineName} />}
      </Card>

      {written ? null : (
        <WorkoutNotesEditor open={writing} onClose={() => setWriting(false)} activityId={activityId} title={notes.title} initial={notes} audience={audience} />
      )}

      {routine && (
        <RoutineChangesSheet
          open={reviewing}
          onClose={() => setReviewing(false)}
          activityId={activityId}
          routine={routine}
          onChanged={(now) => {
            setFresh(now);
            if (now.changes.length > 0) return;
            setReviewing(false);
            toast("Tu rutina ya está así: no hay nada para cambiar.");
          }}
          onSaved={() => {
            setDecided("saved");
            setReviewing(false);
          }}
          onDiscard={() => {
            setDecided("kept");
            setReviewing(false);
          }}
        />
      )}

      <BottomSlot slot="save">
        <Button size="lg" fullWidth onClick={() => leaveTo("/home")}>
          Listo
        </Button>
      </BottomSlot>
    </>
  );
}
