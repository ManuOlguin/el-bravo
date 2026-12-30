"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useSyncExternalStore, useTransition } from "react";
import { Button, InlineNotice, Sheet, SheetOption, toast, toastResult } from "@/src/components/ui";
import { useDraftOwner } from "@/src/features/workout/draft-owner";
import { clearAllDrafts, hasUnsavedDraft } from "@/src/features/workout/useDraftPersistence";
import { closeSheetThen } from "@/src/lib/nav/back";
import { logoutAction, logoutEverywhereAction } from "@/src/server/actions/account";
import { clearReportDraft } from "./report-draft";

const nothing = () => () => undefined;

function clearEverything() {
  clearAllDrafts();
  clearReportDraft();
}

/** Cerrar sesión acá o en todos lados. Recién cuando se cerró se borra lo que quedó a medias: si falla, no se pierde nada. */
export function LogoutSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const owner = useDraftOwner();
  // Se vuelve a leer cada vez que la hoja se abre.
  const losesDraft = useSyncExternalStore(nothing, () => open && hasUnsavedDraft(owner), () => false);
  const failed = () => toast.error("No pudimos conectarnos. Probá de nuevo.");

  const here = () =>
    closeSheetThen(() =>
      start(async () => {
        try {
          await logoutAction();
        } catch (e) {
          // Borra la cookie y redirige a /login: la redirección llega como una excepción y tiene que seguir de largo.
          try {
            unstable_rethrow(e);
          } catch (redirection) {
            clearEverything();
            throw redirection;
          }
          failed();
        }
      })
    );

  const everywhere = () =>
    closeSheetThen(() =>
      start(async () => {
        const result = await logoutEverywhereAction().catch(() => null);
        if (!result) return void failed();
        if (toastResult(result)) {
          clearEverything();
          router.replace("/login");
          router.refresh();
        }
      })
    );

  return (
    <Sheet open={open} onClose={onClose} title="¿Dónde cerrás sesión?">
      {losesDraft ? <InlineNotice className="mb-3">Tenés un entrenamiento sin guardar en este teléfono. Si cerrás sesión, se pierde.</InlineNotice> : null}
      <div className="grid gap-2">
        <SheetOption detail="En los demás seguís adentro" disabled={pending} onClick={here}>
          En este teléfono
        </SheetOption>
        <SheetOption detail="Si perdiste uno o lo usó otra persona" disabled={pending} onClick={everywhere}>
          En todos lados
        </SheetOption>
      </div>
      <Button variant="plain" size="lg" fullWidth className="mt-3.5" onClick={onClose}>
        Quedarme
      </Button>
    </Sheet>
  );
}
