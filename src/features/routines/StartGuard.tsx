"use client";
import { useEffect, useRef } from "react";
import { toast } from "@/src/components/ui";
import { startBlockedText } from "@/src/features/workout/live-copy";
import type { LiveRoutine } from "./live-now";
import { blocksStart } from "./start-guard";

/**
 * Cómo se ve un "Empezar" apagado: como una tecla deshabilitada, con un fondo casi opaco para que el dibujo del afiche no le pise el texto. Con `!` porque
 * `.game-play` y las teclas definen su fondo fuera de las capas de Tailwind.
 */
const OFF =
  "[&_a[aria-disabled=true]]:bg-none! [&_a[aria-disabled=true]]:bg-surface-2/85! [&_a[aria-disabled=true]]:text-fg-muted! [&_a[aria-disabled=true]]:shadow-none!";

/**
 * Con un entrenamiento en curso, los botones de empezar de adentro se ven apagados y al tocarlos avisan en vez de navegar.
 * Siguen siendo links con foco: quien usa teclado o lector de pantalla llega, lo activa y escucha por qué no arranca.
 */
export function StartGuard({ live, keepCurrent = false, children }: { live: LiveRoutine | null; keepCurrent?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Sin dependencias: la lista de adentro cambia (se borra una rutina, llega otra) sin que cambie nada de acá.
  useEffect(() => {
    for (const a of ref.current?.querySelectorAll<HTMLAnchorElement>('a[href$="/live"]') ?? []) {
      if (blocksStart(a.getAttribute("href"), live, keepCurrent)) a.setAttribute("aria-disabled", "true");
      else a.removeAttribute("aria-disabled");
    }
  });

  // En la fase de captura: `Link` de Next respeta `preventDefault`.
  const guard = (e: React.MouseEvent) => {
    const href = (e.target as Element).closest("a")?.getAttribute("href") ?? null;
    if (!live || !blocksStart(href, live, keepCurrent)) return;
    e.preventDefault();
    e.stopPropagation();
    toast(startBlockedText(live.name), { id: "start-blocked" });
  };

  return (
    <div ref={ref} onClickCapture={guard} className={OFF}>
      {children}
    </div>
  );
}
