"use client";

import { useState } from "react";
import { Button, Card, LinkButton, PageHeader } from "@/src/components/ui";
import { useLeaveTo } from "@/src/lib/nav/back";
import { DeleteSeasonDialog, ReopenSeasonDialog } from "./season-dialogs";

/**
 * Editar una temporada que quien mira no puede editar: cerrada, primero la tiene que reabrir el dueño; terminada y sin
 * cerrar (`ended`), solo la cambia el dueño.
 */
export function ClosedSeason({ status, groupId, seasonId, isOwner, ownerName, endPassed }: { status: "ended" | "finalized"; groupId: string; seasonId: string; isOwner: boolean; ownerName: string | null; endPassed: boolean }) {
  const leaveTo = useLeaveTo();
  const [dialog, setDialog] = useState<"reopen" | "delete" | null>(null);
  const close = () => setDialog(null);
  const owner = ownerName ?? "el dueño";
  if (status === "ended") {
    return (
      <div className="mx-auto max-w-screen-sm">
        <PageHeader title="Editar temporada" parent={`/group/${groupId}`} />
        <Card as="section" tone="blue" title="La temporada terminó">
          <p className="mt-1 text-ui-sm text-on-tone">Solo {owner} puede cambiarla.</p>
          <LinkButton href={`/group/${groupId}`} variant="secondary" fullWidth className="mt-3.5">
            Volver al grupo
          </LinkButton>
        </Card>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Editar temporada" parent={`/group/${groupId}`} />
      <Card as="section" tone="blue" title="La temporada está cerrada">
        <p className="mt-1 text-ui-sm text-on-tone">{isOwner ? "Los resultados están congelados. Para cambiar algo, reabrila: se borran los premios entregados y se vuelve a calcular todo." : `Solo ${owner} puede reabrirla.`}</p>
        <div className="mt-3.5 grid grid-cols-1 gap-2">
          {isOwner ? (
            <Button fullWidth onClick={() => setDialog("reopen")}>
              Reabrir la temporada
            </Button>
          ) : null}
          <LinkButton href={`/group/${groupId}/season/${seasonId}`} variant="secondary" fullWidth>
            Ver resultados
          </LinkButton>
        </div>
      </Card>
      {isOwner ? (
        <>
          <Button variant="plain" fullWidth className="mt-3 text-danger" onClick={() => setDialog("delete")}>
            Borrar la temporada
          </Button>
          <ReopenSeasonDialog open={dialog === "reopen"} onClose={close} seasonId={seasonId} groupId={groupId} endPassed={endPassed} />
          <DeleteSeasonDialog open={dialog === "delete"} onClose={close} seasonId={seasonId} onDeleted={() => leaveTo(`/group/${groupId}`)} />
        </>
      ) : null}
    </div>
  );
}
