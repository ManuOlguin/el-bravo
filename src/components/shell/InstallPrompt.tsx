"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, IconButton } from "@/src/components/ui/Button";
import { Icon } from "@/src/components/ui/Icon";
import { useBottomInset, useHasBar } from "./BottomStack";
import { install } from "./install";
import { createInstallOffer } from "./install-offer";

const SHOW_DELAY_MS = 2500;
const AFTER_SHEET_MS = 400;

const never = () => false;

type Mode = "android" | "ios" | null;

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  const nav = navigator as Navigator & { standalone?: boolean };
  const ua = nav.userAgent;
  const iDevice = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1);
  // `standalone` solo existe en Safari de iOS; otros navegadores de iOS no pueden "Agregar a inicio".
  return iDevice && nav.standalone === false && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent);
}

// Se lee al usarlo: con el almacenamiento bloqueado, ya nombrar `localStorage` falla.
const offer = createInstallOffer(
  { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) },
  { getItem: (k) => sessionStorage.getItem(k), setItem: (k, v) => sessionStorage.setItem(k, v) }
);

/**
 * Tarjeta descartable para instalar la PWA.
 * Android/Chrome: usa `beforeinstallprompt`. iOS Safari: explica "Compartir → Agregar a inicio".
 * Solo en celulares, en pantallas con barra (nunca en el entrenamiento en vivo ni en otra tarea) y sin hojas abiertas.
 * Cada cuánto, lo decide `install-offer.ts`. Nunca aparece si la app ya corre instalada.
 */
export function InstallPrompt() {
  const bar = useHasBar();
  const inset = useBottomInset();
  const [mode, setMode] = useState<Mode>(null);
  const [pending, setPending] = useState(false);

  // Siempre, aunque la tarjeta esté descartada: la hoja "Instalar la app" también lo usa.
  useEffect(() => install.listen(window), []);

  const canPrompt = useSyncExternalStore(install.subscribe, install.canPrompt, never);

  useEffect(() => {
    if (!bar) return;
    const ios = isIosSafari();
    if (!ios && !(isAndroid() && canPrompt)) return;

    const show = () => {
      if (isStandalone() || !offer.allowed()) return;
      if (document.querySelector("dialog[open]")) return; // al cerrarse la hoja se vuelve a probar
      offer.shown();
      setMode(ios ? "ios" : "android");
    };
    let timer = window.setTimeout(show, ios ? SHOW_DELAY_MS : 0);
    // Con un respiro: a veces una hoja se cierra para abrir otra.
    const retry = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(show, AFTER_SHEET_MS);
    };
    // `close` no sube por el documento: se lo escucha en la bajada.
    document.addEventListener("close", retry, true);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("close", retry, true);
      setMode(null); // se instaló, o pasaste a una pantalla de tarea: no queda esperando para volver a salir
    };
  }, [bar, canPrompt]);

  if (!mode) return null;

  const dismiss = () => {
    offer.dismissed();
    setMode(null);
  };

  const accept = async () => {
    setPending(true);
    try {
      if ((await install.prompt()) !== "accepted") offer.dismissed();
    } finally {
      setPending(false);
      setMode(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="install-prompt-title"
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-50 mx-auto max-w-sm animate-modal-in rounded-card bg-surface-2 p-4 shadow-card"
      style={inset > 0 ? { bottom: inset + 28 } : undefined}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- ícono estático chico */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p id="install-prompt-title" className="text-ui-sm font-bold">
            Instalá El Bravo en tu celular
          </p>
          {mode === "ios" ? (
            <p className="mt-1 text-ui-xs text-fg-muted">
              Tocá Compartir <Icon name="share" size={16} className="inline-block align-[-3px]" /> → <span className="font-semibold text-fg">Agregar a inicio</span>.
            </p>
          ) : (
            <p className="mt-1 text-ui-xs text-fg-muted">Abrila como app, en pantalla completa y sin la barra del navegador.</p>
          )}
        </div>
        <IconButton label="Cerrar" icon="close" onClick={dismiss} className="-mr-2 -mt-2" />
      </div>
      {mode === "android" && (
        <div className="mt-3 flex flex-wrap items-start justify-end gap-2">
          <Button variant="plain" size="sm" onClick={dismiss}>
            Ahora no
          </Button>
          <Button size="sm" pending={pending} onClick={accept}>
            Instalar
          </Button>
        </div>
      )}
    </div>
  );
}
