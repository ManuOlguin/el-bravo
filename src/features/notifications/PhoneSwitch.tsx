"use client";

import { useState } from "react";
import { Button, InlineNotice, Switch } from "@/src/components/ui";
import { InstallSheet } from "@/src/features/account/InstallSheet";
import type { usePushSubscription } from "./EnablePushCard";

export type PushState = ReturnType<typeof usePushSubscription>["state"];

const BLOCKED: Partial<Record<PushState, string>> = {
  denied: "Bloqueaste las notificaciones de El Bravo. Habilitalas en los ajustes del navegador y volvé acá.",
  unsupported: "Este navegador no puede recibir notificaciones. Probá con Chrome o Safari al día.",
  "ios-install": "En iPhone primero hay que instalar la app.",
};

/** Las notificaciones en este teléfono, y qué hacer si no puede recibirlas. El permiso se pide recién al tocar. */
export function PhoneSwitch({ state, pending, onEnable, onDisable }: { state: PushState; pending: boolean; onEnable(): void; onDisable(): void }) {
  const [help, setHelp] = useState(false);
  const blocked = BLOCKED[state];
  return (
    <>
      <Switch
        checked={state === "on"}
        disabled={pending || state === "checking" || !!blocked}
        onChange={(on) => (on ? onEnable() : onDisable())}
        label="Avisarme en este teléfono"
        description={blocked ? "Ahora no puede" : state === "on" ? "Aunque la app esté cerrada" : "Los ves igual en la campana"}
      />
      {blocked ? (
        <InlineNotice kind="info" className="mt-2">
          {blocked}
        </InlineNotice>
      ) : null}
      {state === "ios-install" ? (
        <Button variant="secondary" fullWidth className="mt-2.5" onClick={() => setHelp(true)}>
          Ver cómo se instala
        </Button>
      ) : null}
      <InstallSheet open={help} onClose={() => setHelp(false)} phone="iphone" />
    </>
  );
}
