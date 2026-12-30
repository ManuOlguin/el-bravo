"use client";
import { useState, useSyncExternalStore } from "react";
import { Button, IconButton, toast } from "@/src/components/ui";
import { askRestNotifications, canAskRestNotifications, dismissRestNotifications } from "../rest-alerts";

const subscribeNothing = () => () => undefined;

/**
 * Una sola vez: ofrecer el aviso de fin del descanso para cuando se está en otra app. Con el teléfono bloqueado no es seguro:
 * depende de que el sistema deje la página corriendo. Se dibuja solo mientras corre un descanso.
 */
export function RestPermission() {
  const canAsk = useSyncExternalStore(subscribeNothing, canAskRestNotifications, () => false);
  const [hidden, setHidden] = useState(false);
  if (!canAsk || hidden) return null;
  return (
    <section aria-label="Notificaciones del descanso" className="flex min-h-13 flex-wrap items-center justify-end gap-x-2 rounded-key bg-well pr-0.5 pl-3.5">
      <p className="min-w-[min(100%,6rem)] flex-1 py-1 leading-tight">
        <b className="block text-ui-sm leading-tight">¿Activar notificaciones?</b>
        <span className="block text-ui-xs leading-tight text-fg-muted">Te avisa si estás en otra app. Con el teléfono bloqueado puede no llegar.</span>
      </p>
      <Button
        size="sm"
        className="my-1 mb-2 shrink-0"
        onClick={async () => {
          setHidden(true);
          if (await askRestNotifications()) toast.success("Listo: te avisamos si estás en otra app.");
        }}
      >
        Activar
      </Button>
      <IconButton
        label="Ahora no"
        icon="close"
        className="shrink-0 text-fg-muted"
        onClick={() => {
          dismissRestNotifications();
          setHidden(true);
        }}
      />
    </section>
  );
}
