"use client";
import { useCallback, useEffect, useRef } from "react";
import { ignoreRelease, longPress } from "@/src/components/game/long-press";

/** El dedo que ya está apoyado cuando aparece la lista. */
export type Finger = { pointerId: number; y: number };

/** Mantener apretado no elige texto ni abre el menú del teléfono. */
export const holdClass = "select-none [-webkit-touch-callout:none]";

/**
 * Mantener apretada la cabecera de un ejercicio, o una serie. Devuelve lo que va en ese elemento, junto con `holdClass`.
 * Un toque corto sigue siendo del botón de adentro, y mover el dedo antes de tiempo sigue siendo scroll.
 * `onPressing` dice cuándo se está manteniendo, para mostrarlo.
 */
export function useHold(onHold: ((finger: Finger) => void) | undefined, onPressing?: (on: boolean) => void) {
  const latest = useRef({ onHold, onPressing });
  useEffect(() => {
    latest.current = { onHold, onPressing };
  });
  const press = useRef<ReturnType<typeof longPress> | null>(null);
  const finger = useRef<Finger>({ pointerId: 0, y: 0 });
  const scrolling = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    press.current?.cancel();
    scrolling.current?.abort();
  }, []);
  useEffect(() => cancel, [cancel]);

  // Una vez levantado, mover el dedo no es scroll. Va desde el principio y sin `passive`: iOS no respeta un `touchmove`
  // que se agrega con el dedo ya apoyado, y sus eventos van siempre al elemento donde empezó el toque.
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const stop = (e: TouchEvent) => {
      if (press.current?.held() && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, []);

  if (!onHold) return {};
  return {
    ref,
    onPointerDown(e: React.PointerEvent) {
      cancel();
      press.current = null;
      // Los eventos de una hoja abierta desde acá suben por React aunque esté en otro lado de la página.
      if (!e.isPrimary || e.button !== 0 || !e.currentTarget.contains(e.target as Node)) return;
      finger.current = { pointerId: e.pointerId, y: e.clientY };
      press.current = longPress(
        () => {
          scrolling.current?.abort();
          ignoreRelease(window);
          // Baja el teclado, y al cerrar la lista el foco no vuelve a un campo.
          (document.activeElement as HTMLElement | null)?.blur();
          navigator.vibrate?.(15);
          latest.current.onHold?.(finger.current);
        },
        (on) => latest.current.onPressing?.(on)
      );
      press.current.down(e.clientX, e.clientY);
      // La página todavía venía corriendo: ese toque es para frenarla.
      scrolling.current = new AbortController();
      window.addEventListener("scroll", cancel, { capture: true, passive: true, signal: scrolling.current.signal });
    },
    onPointerMove(e: React.PointerEvent) {
      if (e.pointerId !== finger.current.pointerId) return;
      finger.current.y = e.clientY;
      press.current?.move(e.clientX, e.clientY);
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(e: React.MouseEvent) {
      if (press.current?.held()) e.preventDefault();
    },
  };
}
