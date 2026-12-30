"use client";

import { useTransition } from "react";
import { Button, Sheet, toast } from "@/src/components/ui";
import { orOffline } from "@/src/features/group/offline";
import { useLeaveTo } from "@/src/lib/nav/back";
import { publishSeasonResultsAction } from "@/src/server/actions/seasons";

/** Publica y lleva a la entrega. Si terminó pero todavía no se cerró, el servidor primero la cierra. */
export function DeliverySheet({ groupId, seasonId, open, onClose }: { groupId: string; seasonId: string; open: boolean; onClose(): void }) {
  const leaveTo = useLeaveTo();
  const [pending, start] = useTransition();
  const publish = () =>
    start(async () => {
      const r = await orOffline(publishSeasonResultsAction(seasonId, "app"));
      if (r.ok) leaveTo(`/group/${groupId}/season/${seasonId}/delivery`);
      else toast.error(r.error);
    });
  // La hoja se dibuja adentro del módulo, que va centrado.
  return (
    <div className="text-left">
    <Sheet open={open} onClose={onClose} title="¿Entregar en la app?">
      <p className="text-ui-sm text-fg-muted">Se publican los resultados: todo el grupo ve los premios de a uno y el podio.</p>
      <Button size="lg" fullWidth className="mt-5" pending={pending} onClick={publish}>
        Publicar y entregar
      </Button>
    </Sheet>
    </div>
  );
}
