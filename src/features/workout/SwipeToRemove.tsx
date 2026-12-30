"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/src/components/ui";
import { ignoreRelease } from "@/src/components/game/long-press";
import { REVEAL, swipe } from "./swipe";

/**
 * Una serie que se corre hacia la izquierda y descubre "Borrar". Correrla sola no borra nada: hay que tocar el botón.
 * Con el teclado o un lector de pantalla se quita desde la hoja de la serie; acá el botón existe solo mientras se ve.
 * Las hojas van afuera: lo que está adentro se corre. `onRemove` en `null`: no se puede quitar y no se corre.
 */
export function SwipeToRemove({
  label,
  onRemove,
  className,
  children,
}: {
  /** Lo que se quita, para el lector de pantalla: "la serie 3 de Press". */
  label: string;
  onRemove: (() => void) | null;
  /** El dibujo de la fila: es lo que se corre. */
  className?: string;
  children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement | null>(null);
  const [gesture] = useState(swipe);
  /** "closing": vuelve a su lugar, y todavía hay que recortarla. */
  const [rest, setRest] = useState<"closed" | "closing" | "open">("closed");
  /** Dónde la tiene el dedo. */
  const [drag, setDrag] = useState<number | null>(null);
  const open = rest === "open" && onRemove !== null;
  const at = drag ?? (open ? -REVEAL : 0);
  const active = drag !== null || (rest !== "closed" && onRemove !== null);

  const settle = (stays: boolean | null) => {
    if (stays === null) return;
    setDrag(null);
    // Si ya está en su lugar no hay nada que animar, ni quien avise que terminó.
    setRest(stays ? "open" : at === 0 ? "closed" : "closing");
  };

  // Tocar en otro lado, correr la página o ir a otro control (también abrir una hoja, que se lleva el foco) la cierra.
  useEffect(() => {
    if (!open) return;
    const listening = new AbortController();
    const on = (type: string, away: (target: Node) => boolean) =>
      window.addEventListener(type, (e) => { if (away(e.target as Node)) setRest("closing"); }, { capture: true, passive: true, signal: listening.signal });
    on("pointerdown", (t) => !row.current?.contains(t));
    on("scroll", (t) => t.contains(row.current));
    on("focusin", (t) => !(t as Element).closest("[data-swipe-remove]"));
    return () => listening.abort();
  }, [open]);

  // Con la fila en el dedo, moverlo no es scroll aunque se tuerza. Va desde el principio y sin `passive`, como en `useHold`.
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      row.current = el;
      if (!el) return;
      const stop = (e: TouchEvent) => {
        if (gesture.held() && e.cancelable) e.preventDefault();
      };
      el.addEventListener("touchmove", stop, { passive: false });
      return () => {
        row.current = null;
        el.removeEventListener("touchmove", stop);
      };
    },
    [gesture]
  );

  return (
    // El margen de 3 px es para no recortar el aro de la serie que toca.
    <div
      ref={ref}
      data-swipe={open ? "open" : "closed"}
      className={cn("relative -m-[3px] rounded-[17px] p-[3px]", onRemove && "touch-pan-y touch-pinch-zoom", active && "overflow-clip")}
      onPointerDown={(e) => {
        // Un segundo dedo no toca lo que está haciendo el primero.
        if (!e.isPrimary) return;
        settle(gesture.cancel());
        // Con el mouse, arrastrar sobre un campo es elegir su texto.
        if (!onRemove || e.pointerType === "mouse") return;
        gesture.down({ x: e.clientX, y: e.clientY, t: e.timeStamp, open, width: window.innerWidth });
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary) return;
        const before = gesture.held();
        const x = gesture.move(e.clientX, e.clientY, e.timeStamp);
        if (x === null) return;
        // Soltar no toca lo que quedó debajo del dedo.
        if (!before) ignoreRelease(window);
        setDrag(x);
      }}
      onPointerUp={(e) => e.isPrimary && settle(gesture.up(e.timeStamp))}
      onPointerCancel={(e) => e.isPrimary && settle(gesture.cancel())}
      onClick={() => open && setRest("closing")}
    >
      <div
        className={cn("relative", drag === null && "transition-transform duration-200 ease-out")}
        style={active ? { transform: `translateX(${at}px)` } : undefined}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && rest === "closing" && drag === null) setRest("closed");
        }}
      >
        {/* Abierta, el primer toque en la fila solo la devuelve a su lugar. */}
        <div className={cn(className, open && "pointer-events-none")}>{children}</div>
        {active ? (
          <button
            type="button"
            data-swipe-remove=""
            inert={!open}
            aria-label={`Borrar ${label}`}
            onClick={onRemove ?? undefined}
            className="absolute inset-y-0 left-full ml-[6px] w-[100px] rounded-[14px] bg-danger text-[length:min(var(--text-ui-sm),24px)] font-bold text-danger-edge focus-visible:-outline-offset-4 active:bg-danger-edge"
          >
            Borrar
          </button>
        ) : null}
      </div>
    </div>
  );
}
