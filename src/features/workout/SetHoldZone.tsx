"use client";
import { cn } from "@/src/components/ui";
import { holdClass, useHold } from "./sort";

/**
 * Lo que está a la izquierda de los campos de una serie, hasta el borde de la tarjeta: mantenerlo apretado abre la hoja
 * de la serie. Los toques cortos siguen siendo de los botones de adentro. Los campos quedan afuera (ahí el teléfono
 * abre su menú de pegar) y el tilde también.
 * `className` lleva los márgenes que la estiran sin mover las columnas.
 */
export function SetHoldZone({ onHold, onPressing, className, children }: { onHold(): void; onPressing(on: boolean): void; className: string; children: React.ReactNode }) {
  const hold = useHold(onHold, onPressing);
  return (
    <div {...hold} data-set-hold="" className={cn(holdClass, className)}>
      {children}
    </div>
  );
}
