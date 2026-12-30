"use client";
import { useSyncExternalStore } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * El permiso de Chrome para ofrecer la instalación. Llega una sola vez, apenas carga la app, y sirve para un solo
 * intento: por eso se guarda acá y lo usan tanto la tarjeta como la hoja "Instalar la app".
 */
export function createInstallStore() {
  const listeners = new Set<() => void>();
  let deferred: BeforeInstallPromptEvent | null = null;
  const set = (e: BeforeInstallPromptEvent | null) => {
    if (e === deferred) return;
    deferred = e;
    listeners.forEach((fn) => fn());
  };

  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    canPrompt: () => deferred !== null,
    /** Empieza a escuchar al navegador. Lo llama `InstallPrompt`, que está en todas las pantallas. */
    listen(win: Pick<EventTarget, "addEventListener" | "removeEventListener">) {
      const onBefore = (e: Event) => {
        e.preventDefault();
        set(e as BeforeInstallPromptEvent);
      };
      const onInstalled = () => set(null);
      win.addEventListener("beforeinstallprompt", onBefore);
      win.addEventListener("appinstalled", onInstalled);
      return () => {
        win.removeEventListener("beforeinstallprompt", onBefore);
        win.removeEventListener("appinstalled", onInstalled);
      };
    },
    /** Muestra el diálogo del navegador. `null` si ahora no se puede. */
    async prompt(): Promise<"accepted" | "dismissed" | null> {
      const e = deferred;
      if (!e) return null;
      try {
        await e.prompt();
        return (await e.userChoice).outcome;
      } finally {
        set(null);
      }
    },
  };
}

export const install = createInstallStore();

const promptInstall = async () => void (await install.prompt());
const never = () => false;

/** Para la hoja "Instalar la app": si `canPrompt`, `prompt()` abre el diálogo de Chrome; si no, van los pasos escritos. */
export function useInstallPrompt(): { canPrompt: boolean; prompt(): Promise<void> } {
  const canPrompt = useSyncExternalStore(install.subscribe, install.canPrompt, never);
  return { canPrompt, prompt: promptInstall };
}
