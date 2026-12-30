import type { ReactNode } from "react";

export type BottomSlotName = "live" | "save";
export type BottomSlots = Record<BottomSlotName, ReactNode>;

const EMPTY: BottomSlots = { live: null, save: null };

/** Qué hay en la pila de abajo y cuánto mide. Es un store y no un contexto: también lo lee lo que está fuera del shell. */
export function createBottomSlots() {
  const entries: Record<BottomSlotName, Map<string, ReactNode>> = { live: new Map(), save: new Map() };
  const listeners = new Set<() => void>();
  let slots = EMPTY;
  let height = 0;
  const tasks = new Set<string>();

  const emit = () => listeners.forEach((fn) => fn());
  const update = () => {
    // Si dos piezas usan el mismo lugar (una pantalla que sale y otra que entra), vale la última.
    const last = (name: BottomSlotName) => [...entries[name].values()].at(-1) ?? null;
    slots = { live: last("live"), save: last("save") };
    emit();
  };

  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    getSlots: () => slots,
    getServerSlots: () => EMPTY,
    getHeight: () => height,
    getServerHeight: () => 0,
    set(name: BottomSlotName, id: string, node: ReactNode) {
      entries[name].set(id, node);
      update();
    },
    remove(name: BottomSlotName, id: string) {
      if (entries[name].delete(id)) update();
    },
    /** Hay una pantalla que se declaró "de tarea" mientras se muestra. */
    isTask: () => tasks.size > 0,
    isServerTask: () => false,
    addTask(id: string) {
      tasks.add(id);
      emit();
      return () => {
        tasks.delete(id);
        emit();
      };
    },
    setHeight(px: number) {
      if (px === height) return;
      height = px;
      emit();
    },
  };
}

export const bottomSlots = createBottomSlots();
