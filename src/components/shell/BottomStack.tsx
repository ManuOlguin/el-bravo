"use client";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { cn } from "@/src/components/ui/cn";
import { BottomNav } from "./BottomNav";
import { bottomSlots, type BottomSlotName } from "./bottom-slots";
import { hasBar } from "./nav-items";

/**
 * Pone algo en la pila de abajo. Orden fijo, de arriba hacia abajo: "live", "save" y la barra.
 * El contenido se dibuja fuera de la pantalla que lo pide: un botón de enviar necesita `form="<id del form>"`.
 */
export function BottomSlot({ slot, children }: { slot: BottomSlotName; children: React.ReactNode }): null {
  const id = useId();
  useLayoutEffect(() => bottomSlots.set(slot, id, children), [slot, id, children]);
  useLayoutEffect(() => () => bottomSlots.remove(slot, id), [slot, id]);
  return null;
}

/** Alto de la pila en píxeles (0 si no hay nada abajo). `AppShell` lo usa para dejar libre el contenido. */
export function useBottomInset(): number {
  return useSyncExternalStore(bottomSlots.subscribe, bottomSlots.getHeight, bottomSlots.getServerHeight);
}

/**
 * Para la pantalla que es de tarea según su estado y no según su ruta (el resumen recién terminado): mientras `on`,
 * no lleva barra. Las demás lo dicen en `nav-items.ts` con `bar: false`.
 */
export function useTaskScreen(on: boolean): void {
  const id = useId();
  useLayoutEffect(() => (on ? bottomSlots.addTask(id) : undefined), [on, id]);
}

/** La pantalla actual lleva barra (en el celular) y menú (en computadora). */
export function useHasBar(): boolean {
  const pathname = usePathname();
  const task = useSyncExternalStore(bottomSlots.subscribe, bottomSlots.isTask, bottomSlots.isServerTask);
  return hasBar(pathname) && !task;
}

/** El único elemento pegado abajo de toda la app. */
export function BottomStack() {
  const bar = useHasBar();
  const { live, save } = useSyncExternalStore(bottomSlots.subscribe, bottomSlots.getSlots, bottomSlots.getServerSlots);
  const ref = useRef<HTMLDivElement>(null);
  const busy = live !== null || save !== null;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => bottomSlots.setHeight(el.offsetHeight));
    observer.observe(el);
    return () => {
      observer.disconnect();
      bottomSlots.setHeight(0);
    };
  }, []);

  return (
    <div ref={ref} data-testid="bottom-stack" className="fixed inset-x-0 bottom-0 z-40 rounded-t-[26px] bg-surface-1 sm:bg-transparent">
      {busy && (
        <div className={cn("mx-auto grid max-w-screen-sm grid-cols-1 gap-2.5 px-4 pt-3 sm:pb-4", bar ? "pb-1" : "pb-[calc(env(safe-area-inset-bottom)+0.75rem)]")}>
          {live}
          {save}
        </div>
      )}
      {bar && <BottomNav flat={busy} />}
    </div>
  );
}
