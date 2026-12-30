"use client";

import { useState } from "react";
import { useInstallPrompt } from "@/src/components/shell/install";
import { Button, Segmented, Sheet } from "@/src/components/ui";
import { installSteps, type InstallPhone } from "./install";

/** Cómo instalar la app, con los pasos de cada teléfono. `phone` es el que viene marcado. */
export function InstallSheet({ open, onClose, phone }: { open: boolean; onClose(): void; phone: InstallPhone }) {
  const { canPrompt, prompt } = useInstallPrompt();
  const [chosen, setChosen] = useState<InstallPhone | null>(null);
  const shown = chosen ?? phone;
  const withButton = shown === "android" && canPrompt;
  return (
    <Sheet open={open} onClose={onClose} title="Instalar la app">
      <p className="mb-3.5 text-ui-sm text-fg-muted">Se abre a pantalla completa. En iPhone es la única forma de que te lleguen las notificaciones.</p>
      <Segmented<InstallPhone>
        label="Tu teléfono"
        options={[
          { id: "android", label: "Android" },
          { id: "iphone", label: "iPhone" },
        ]}
        value={shown}
        onChange={setChosen}
      />
      <ol className="mt-4.5 grid gap-3.5">
        {installSteps(shown, canPrompt).map((step, i) => (
          <li key={step} className="flex items-center gap-3 text-ui-sm">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 font-bold">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">{step}</span>
          </li>
        ))}
      </ol>
      {shown === "iphone" ? <p className="mt-3.5 text-ui-xs text-fg-muted">Necesitás iOS 16.4 o más nuevo.</p> : null}
      {withButton ? (
        <Button size="lg" fullWidth className="mt-5" onClick={() => void prompt()}>
          Instalar
        </Button>
      ) : null}
    </Sheet>
  );
}
