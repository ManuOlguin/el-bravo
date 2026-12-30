"use client";

import { useEffect } from "react";
import { Logo } from "@/src/components/shell/Logo";
import { Button } from "@/src/components/ui";
import { clearReportDraft } from "@/src/features/account/report-draft";
import { clearAllDrafts } from "@/src/features/workout/useDraftPersistence";
import { useLeaveTo } from "@/src/lib/nav/back";

/** Lo que quedó a medias vive en el teléfono: si no se borra, lo vería quien entre después. */
function clearLocalDrafts() {
  clearAllDrafts();
  clearReportDraft();
}

export function AccountDeleted() {
  const leaveTo = useLeaveTo();
  useEffect(clearLocalDrafts, []);
  return (
    <div className="mx-auto flex min-h-dvh max-w-screen-sm flex-col items-center justify-center px-6 text-center">
      <Logo size={32} />
      <h1 className="mt-8 font-title text-ui-lg text-balance">Borraste tu cuenta</h1>
      <p className="mt-2 text-ui-sm text-balance text-fg-muted">Cerramos tu sesión en todos tus aparatos.</p>
      <Button variant="secondary" size="lg" fullWidth className="mt-6" onClick={() => leaveTo("/login")}>
        Ir a la entrada
      </Button>
    </div>
  );
}
