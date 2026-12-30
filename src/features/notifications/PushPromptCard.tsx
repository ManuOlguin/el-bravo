"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, Card } from "@/src/components/ui";
import { usePushSubscription } from "./EnablePushCard";

const DISMISS_KEY = "elbravo:push-prompt-dismissed-at";
const DISMISS_MS = 14 * 24 * 60 * 60 * 1000; // vuelve a ofrecerse a las 2 semanas

function dismissedRecently() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY));
    return at > 0 && Date.now() - at < DISMISS_MS;
  } catch {
    return false;
  }
}
const subscribeNothing = () => () => undefined;

/**
 * Home: invita a activar las notificaciones push con un toque (el navegador solo deja pedir el permiso
 * después de un toque). Solo aparece si se pueden activar y todavía no están; "Ahora no" la esconde 2 semanas.
 * En iPhone sin instalar explica que primero hay que agregarla a inicio.
 */
export function PushPromptCard({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const { state, pending, enable } = usePushSubscription(vapidPublicKey);
  const dismissed = useSyncExternalStore(subscribeNothing, dismissedRecently, () => true);
  const [hidden, setHidden] = useState(false);
  if (dismissed || hidden || (state !== "off" && state !== "ios-install")) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // sin storage: vuelve a aparecer en la próxima visita
    }
    setHidden(true);
  };

  return (
    <Card as="section" label="Notificaciones">
      <p className="text-ui-sm font-semibold">¿Activar notificaciones?</p>
      <p className="mt-0.5 text-ui-xs text-fg-muted">
        {state === "off"
          ? "Para enterarte cuando te reaccionan o cambia tu puesto en la temporada."
          : "En iPhone, primero instalá la app: Compartir → Agregar a inicio, abrila desde el ícono y activalas desde acá."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {/* Secundario: el botón principal de Inicio es "Empezar". */}
        {state === "off" ? (
          <Button size="sm" variant="secondary" pending={pending} onClick={() => enable("Listo. En Ajustes elegís cuáles.")}>
            Activar
          </Button>
        ) : null}
        <Button size="sm" variant="plain" onClick={dismiss}>
          Ahora no
        </Button>
      </div>
    </Card>
  );
}
