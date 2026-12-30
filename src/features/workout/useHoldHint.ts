"use client";
import { useEffect } from "react";
import { toast } from "@/src/components/ui";
import { canShowHint, HOLD_HINT, hintPending, markHintShown } from "./hold-hint";

const CHECK_MS = 300;

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Alguna zona de mantener apretado a la vista, y no debajo de una barra. */
const setInView = () =>
  [...document.querySelectorAll("[data-set-hold]")].some((el) => {
    const b = el.getBoundingClientRect();
    return b.top >= 0 && b.bottom <= window.innerHeight && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  });

/**
 * El aviso de cómo quitar una serie, la primera vez que se ven. `active`: la pantalla ya tiene ejercicios.
 * `scroller`: si la pantalla tiene su propio encabezado, lo que corre debajo; el aviso va ahí y no tapa los botones de arriba.
 */
export function useHoldHint(active: boolean, scroller?: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active || !hintPending(browserStorage())) return;
    let last = Date.now();
    let touching = false;
    const listening = new AbortController();
    const on = (types: string[], run: () => void) => types.forEach((t) => window.addEventListener(t, run, { capture: true, passive: true, signal: listening.signal }));
    on(["pointerdown", "pointerup", "pointercancel", "keydown", "scroll"], () => (last = Date.now()));
    on(["pointerdown"], () => (touching = true));
    on(["pointerup", "pointercancel"], () => (touching = false));
    const stop = () => {
      clearInterval(timer);
      listening.abort();
    };
    const timer = setInterval(() => {
      const ready = canShowHint({
        quietMs: Date.now() - last,
        touching,
        typing: !!document.activeElement?.matches("input, textarea, select"),
        dialogOpen: !!document.querySelector("dialog[open]"),
        toastUp: !!document.querySelector("[data-sonner-toast]"),
        setInView: setInView(),
        pageVisible: document.visibilityState === "visible",
      });
      if (!ready) return;
      stop();
      // Se vuelve a mirar: pudo salir en otra pestaña.
      if (!hintPending(browserStorage()) || !markHintShown(browserStorage())) return;
      const top = scroller?.current?.getBoundingClientRect().top;
      // Se le resta el lugar de siempre, el de `Toaster`.
      toast(HOLD_HINT, { duration: 8000, style: top === undefined ? undefined : { top: `max(0px, calc(${Math.round(top)}px - 4rem - env(safe-area-inset-top)))` } });
    }, CHECK_MS);
    return stop;
  }, [active, scroller]);
}
