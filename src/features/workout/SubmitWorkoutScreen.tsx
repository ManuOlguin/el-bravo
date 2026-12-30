"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, InlineNotice, Spinner, cn, toast } from "@/src/components/ui";
import { uploadPendingPhotos } from "@/src/features/media";
import { useLeaveTo, useSheetHistory } from "@/src/lib/nav/back";
import type { ActivityInput } from "@/src/schemas/workout";
import { createActivityAction, updateActivityAction } from "@/src/server/actions/activities";
import { buildCelebrationSteps } from "./celebration";
import { Celebration } from "./celebration/Celebration";
import { editedText } from "./edit-text";
import { failedPhotosText, getFailedPhotos, setFailedPhotos } from "./failed-photos";
import { mustUpdate } from "./resend";
import { inputSummary } from "./state";
import type { SubmitOutcome } from "./types";

type Phase = "saving" | "photos" | "error" | "done";
type StepState = "pending" | "active" | "done";

const SAVE_ERROR = { create: "No se pudo guardar. Está a salvo en este teléfono.", edit: "No se pudo guardar. Tus cambios siguen acá." };

/** Al editar no hay resumen donde avisarlo: la foto que no subió se reintenta desde el aviso. */
function toastFailedPhotos(activityId: string, onUploaded: () => void) {
  const files = getFailedPhotos(activityId);
  if (files.length === 0) return;
  toast.error(`${failedPhotosText(files.length)} El entrenamiento está guardado.`, {
    duration: Infinity,
    action: {
      label: "Reintentar",
      onClick: () => {
        const pending = getFailedPhotos(activityId);
        void uploadPendingPhotos(activityId, pending).then(({ failed }) => {
          setFailedPhotos(activityId, failed);
          if (failed.length < pending.length) onUploaded();
          if (failed.length === 0) toast.success(pending.length === 1 ? "La foto subió." : "Las fotos subieron.");
          else toastFailedPhotos(activityId, onUploaded);
        });
      },
    },
  });
}

function Step({ state, children }: { state: StepState; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", state === "done" ? "bg-primary text-on-primary" : "bg-surface-2 text-fg-muted")}
      >
        {state === "done" ? <Icon name="check" size={16} /> : state === "active" ? <Spinner size={14} /> : null}
      </span>
      <span className={cn("text-ui-sm", state === "pending" && "text-fg-muted")}>{children}</span>
    </li>
  );
}

/**
 * Manda el entrenamiento: "Guardando → Calculando puntos → Subiendo fotos". Si falla, avisa sobre la misma pantalla:
 * "Reintentar" manda el MISMO `clientRequestId` (no duplica) y "Volver a editar" deja todo como estaba.
 * Al crear pasa por el festejo; al salir va a la pantalla del entrenamiento, que hace de resumen.
 */
export function SubmitWorkoutScreen({
  open,
  kind,
  activityId: editingId,
  input,
  photos,
  title,
  mixedRoutines = false,
  onBackToEdit,
  onSaved,
}: {
  open: boolean;
  kind: "create" | "edit";
  /** Solo al editar. */
  activityId?: string;
  input: ActivityInput | null;
  photos: File[];
  /** La rutina o la actividad: "Piernas". */
  title: string;
  /** No salió de una sola rutina: el resumen no ofrece cambiar ninguna. */
  mixedRoutines?: boolean;
  onBackToEdit(): void;
  /** Se guardó (antes de subir fotos): el padre limpia el borrador. */
  onSaved?(activityId: string): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const leaveTo = useLeaveTo();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("saving");
  const [error, setError] = useState(SAVE_ERROR[kind]);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);
  const started = useRef<ActivityInput | null>(null);
  /** Todo lo que se intentó mandar desde que se abrió la pantalla. */
  const sent = useRef<ActivityInput[]>([]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const steps = useMemo(
    () =>
      outcome && kind === "create"
        ? buildCelebrationSteps(outcome.effects.scoring, outcome.effects.badges, outcome.celebration ?? null, outcome.replayed, outcome.updated)
        : [],
    [outcome, kind]
  );
  const summary = useMemo(() => (input ? inputSummary(input) : null), [input]);
  const celebrating = phase === "done" && steps.length > 0 && summary !== null;

  // `leaveTo` también avisa a esta capa que se cierre: la salida se hace una sola vez.
  const leaving = useRef(false);
  const goToSummary = useCallback(() => {
    if (leaving.current || !outcome) return;
    leaving.current = true;
    if (outcome.routineGone) toast("La rutina ya no existe. El entrenamiento quedó guardado igual.", { duration: 8000 });
    if (kind === "create") {
      leaveTo(`/workout/${outcome.activityId}?just=1${mixedRoutines ? "&mixed=1" : ""}`);
      return;
    }
    leaveTo(`/workout/${outcome.activityId}`);
    // El último queda arriba: primero se leen los puntos y después queda el de la foto, que no se va solo.
    toastFailedPhotos(outcome.activityId, () => router.refresh());
    toast.success(editedText(outcome.effects.scoring), { duration: 6000 });
  }, [leaveTo, outcome, kind, router, mixedRoutines]);

  // El atrás del teléfono: guardando no hace nada, con error vuelve a editar y en el festejo va al resumen.
  const onBack = () => {
    if (phase === "error") onBackToEdit();
    else if (phase === "done") goToSummary();
  };
  useSheetHistory(open, onBack);

  const submit = useCallback(
    async (body: ActivityInput) => {
      setPhase("saving");
      const earlier = sent.current;
      sent.current = [...earlier, body];
      let result: SubmitOutcome;
      try {
        if (kind === "edit" && editingId) {
          const r = await updateActivityAction(editingId, body);
          if (!r.ok) throw Object.assign(new Error(r.error), { userMessage: r.error });
          result = { activityId: editingId, effects: r.data.effects, sharedDaySeasonIds: r.data.sharedDaySeasonIds, replayed: false, routineGone: r.data.routineGone };
        } else {
          const r = await createActivityAction(body);
          if (!r.ok) throw Object.assign(new Error(r.error), { userMessage: r.error });
          result = r.data;
          if (mustUpdate(r.data.replayed, earlier, body)) {
            const u = await updateActivityAction(r.data.activityId, body);
            if (!u.ok) throw Object.assign(new Error(u.error), { userMessage: u.error });
            result = { ...result, effects: u.data.effects, updated: true, routineGone: u.data.routineGone };
          }
        }
      } catch (e) {
        setError((e as { userMessage?: string }).userMessage ?? SAVE_ERROR[kind]);
        setPhase("error");
        return;
      }
      setOutcome(result);
      onSaved?.(result.activityId);
      if (photos.length > 0) {
        setPhase("photos");
        const { failed } = await uploadPendingPhotos(result.activityId, photos);
        setFailedPhotos(result.activityId, failed);
      }
      setPhase("done");
    },
    [kind, editingId, photos, onSaved]
  );

  // Arranca el envío al abrir (una sola vez por input, aun con el doble efecto de StrictMode).
  useEffect(() => {
    if (!open || !input || started.current === input) return;
    started.current = input;
    void submit(input);
  }, [open, input, submit]);

  // Sin nada que festejar (al editar) va directo.
  useEffect(() => {
    if (phase === "done" && steps.length === 0) goToSummary();
  }, [phase, steps, goToSummary]);

  const failed = phase === "error";
  return (
    <dialog
      ref={ref}
      aria-label={celebrating ? "Festejo del entrenamiento" : "Guardando tu entrenamiento"}
      onCancel={(e) => {
        e.preventDefault();
        if (failed) onBackToEdit();
      }}
      // Chrome cierra igual al insistir con Escape: si todavía no terminó, vuelve a abrirse.
      onClose={() => {
        if (open && ref.current && !ref.current.open) ref.current.showModal();
      }}
      className={cn(
        "m-0 w-screen max-w-none overflow-y-auto p-0 text-fg",
        failed ? "mt-auto h-fit max-h-dvh rounded-t-[26px] bg-surface-1 backdrop:bg-scrim/60" : "h-dvh max-h-none bg-bg backdrop:bg-bg"
      )}
    >
      {celebrating ? (
        <div className="flex h-full flex-col pt-safe">
          <Celebration steps={steps} summary={summary} title={title} onDone={goToSummary} />
        </div>
      ) : failed ? (
        <div className="mx-auto grid max-w-screen-sm grid-cols-1 gap-2.5 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <InlineNotice
            kind="danger"
            action={
              <Button size="sm" onClick={() => input && void submit(input)}>
                Reintentar
              </Button>
            }
          >
            {error}
          </InlineNotice>
          <Button variant="secondary" fullWidth onClick={onBackToEdit}>
            Volver a editar
          </Button>
        </div>
      ) : (
        <div className="mx-auto flex min-h-full w-full max-w-screen-sm flex-col items-center justify-center gap-6 px-4 py-10">
          <h2 className="w-full text-center font-title text-[length:min(2rem,10vw)] leading-tight break-words">{kind === "edit" ? "Guardando los cambios" : "Guardando tu entrenamiento"}</h2>
          <ol className="grid gap-3" aria-label="Pasos">
            <Step state={phase === "saving" ? "active" : "done"}>Guardando</Step>
            <Step state={phase === "saving" ? "pending" : "done"}>Calculando puntos</Step>
            {photos.length > 0 && <Step state={phase === "saving" ? "pending" : phase === "photos" ? "active" : "done"}>Subiendo fotos</Step>}
          </ol>
        </div>
      )}
    </dialog>
  );
}
