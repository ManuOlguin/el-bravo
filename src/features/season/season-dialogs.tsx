"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ConfirmDanger, toastResult } from "@/src/components/ui";
import { orOffline } from "@/src/features/group/offline";
import { closeSheetThen, useLeaveTo } from "@/src/lib/nav/back";
import type { ActionResult } from "@/src/server/http/result";
import { deleteSeasonAction, finalizeSeasonAction, reopenSeasonAction } from "@/src/server/actions/seasons";

/** Lo que un admin puede hacerle a una temporada entera. Cada diálogo pregunta, lo hace y vuelve a pedir la pantalla. */
type DialogProps = { open: boolean; onClose(): void; seasonId: string };

function useSeasonAction(onDone?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult<unknown>>) =>
    start(async () => {
      if (!toastResult(await orOffline(action()))) return;
      if (onDone) onDone();
      else closeSheetThen(() => router.refresh());
    });
  return { pending, run };
}

/** Terminarla antes de la fecha de fin. En modo automático publica sola. */
export function CloseSeasonDialog({ open, onClose, seasonId, resultsReveal }: DialogProps & { resultsReveal: "auto" | "manual" }) {
  const { pending, run } = useSeasonAction();
  return (
    <ConfirmDanger
      open={open}
      onClose={onClose}
      title="¿Cerrar la temporada ahora?"
      description={
        resultsReveal === "auto"
          ? "Se congelan los puntos y se publican los resultados. El grupo recibe una notificación."
          : "Se congelan los puntos y la entrega la hacés cuando quieras. El grupo recibe una notificación."
      }
      confirmLabel="Cerrar temporada"
      safeLabel="Seguir compitiendo"
      pending={pending}
      onConfirm={() => run(() => finalizeSeasonAction(seasonId))}
    />
  );
}

/** Se reabre para corregir algo: después lleva a editarla. `endPassed`: su fecha de fin ya pasó. */
export function ReopenSeasonDialog({ open, onClose, seasonId, groupId, endPassed }: DialogProps & { groupId: string; endPassed: boolean }) {
  const leaveTo = useLeaveTo();
  const { pending, run } = useSeasonAction(() => leaveTo(`/group/${groupId}/season/${seasonId}/edit`));
  return (
    <ConfirmDanger
      open={open}
      onClose={onClose}
      title="¿Reabrir la temporada?"
      description={
        <>
          <p>
            Se borra la entrega de premios y se vuelve a hacer cuando publiques. Los resultados dejan de estar publicados y los puntos se vuelven a calcular. El grupo recibe una notificación.
          </p>
          {endPassed ? <p className="mt-2">La fecha de fin ya pasó: si no la cambiás, se vuelve a cerrar esta misma noche.</p> : null}
        </>
      }
      confirmLabel="Reabrir"
      safeLabel="Dejarla como está"
      pending={pending}
      onConfirm={() => run(() => reopenSeasonAction(seasonId))}
    />
  );
}

export function DeleteSeasonDialog({ open, onClose, seasonId, onDeleted }: DialogProps & { onDeleted(): void }) {
  const { pending, run } = useSeasonAction(onDeleted);
  return (
    <ConfirmDanger
      open={open}
      onClose={onClose}
      title="¿Borrar la temporada?"
      description="Se borran el ranking y los premios de esta temporada para todos. Los entrenamientos no se borran."
      confirmLabel="Borrar temporada"
      safeLabel="No borrar"
      pending={pending}
      onConfirm={() => run(() => deleteSeasonAction(seasonId))}
    />
  );
}
