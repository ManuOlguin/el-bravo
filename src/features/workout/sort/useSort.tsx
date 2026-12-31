"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/src/components/ui";
import type { ExerciseDraft, WorkoutAction } from "../state";
import { normalizeSupersets } from "../superset";
import { movedText, stepsBack, stepsTo, type Step } from "./order";
import { SortDialog, type Sorting } from "./SortDialog";
import type { Finger } from "./useHold";

/** Lo que recibe la tarjeta de un ejercicio para poder ordenarlo. */
export type SortControls = {
  /** "Ordenar" del menú: la lista con flechas, con este marcado. */
  open(): void;
  /** Mantener apretado: la lista aparece con este bajo el dedo. */
  hold(finger: Finger): void;
};

/**
 * Marca la cabecera de cada ejercicio, para llevar la vista ahí al soltarlo. Sin su clave: es al azar, y la que dibuja
 * el servidor no es la del teléfono.
 */
export const sortAnchor = { "data-sort-anchor": "" };

const seriesOf = (e: ExerciseDraft) => (e.sets.length === 1 ? "1 serie" : `${e.sets.length} series`);

/** Ordenar los ejercicios de un borrador: el editor de rutinas, el entrenamiento en vivo y el que ya pasó. */
export function useSort(exercises: ExerciseDraft[], dispatch: React.Dispatch<WorkoutAction>, detail: (e: ExerciseDraft) => string = seriesOf) {
  const [sorting, setSorting] = useState<Sorting | null>(null);
  /** El orden al abrir; `null` cerrada. El diálogo avisa que se cerró también cuando lo cerramos nosotros. */
  const before = useRef<string[] | null>(null);
  const keys = exercises.map((e) => e.key);
  const latest = useRef(exercises);
  useEffect(() => {
    latest.current = exercises;
  });

  const run = (steps: Step[]) => steps.forEach((s) => dispatch({ type: "moveExercise", ...s }));
  const start = (key: string, finger: Finger | null) => {
    before.current = keys;
    setSorting({ key, finger });
  };
  const close = (dropped?: string) => {
    const was = before.current;
    if (!was) return;
    before.current = null;
    setSorting(null);
    // Llega un momento después de soltar, desde un dibujo anterior al movimiento: el orden de ahora es el de `latest`.
    const list = latest.current;
    const now = list.map((e) => e.key);
    if (was.join() === now.join()) return;
    // Quien quedó lejos de su superserie sale recién ahora. "Deshacer" vuelve a unir a los que esto separó.
    const settled = normalizeSupersets(list);
    const supersets = Object.fromEntries(list.flatMap((e, i) => (settled[i] === e ? [] : [[e.key, e.superset ?? null]])));
    dispatch({ type: "settleSupersets" });
    const place = dropped ? now.indexOf(dropped) : -1;
    if (dropped) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Un momento después: cerrar la hoja vuelve un paso en el historial, y eso repone el scroll.
      setTimeout(() => document.querySelectorAll("[data-sort-anchor]")[place]?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }), 60);
    }
    const name = exercises.find((e) => e.key === dropped)?.exercise.name;
    toast(name && dropped ? movedText(name, place + 1) : "Cambiaste el orden.", {
      duration: 8000,
      action: {
        label: "Deshacer",
        onClick: () => {
          run(stepsBack(latest.current.map((e) => e.key), was));
          dispatch({ type: "restoreSupersets", supersets });
        },
      },
    });
  };

  return {
    /** Con un solo ejercicio no hay nada que ordenar. */
    sortOf: (key: string): SortControls | undefined => (keys.length > 1 ? { open: () => start(key, null), hold: (finger) => start(key, finger) } : undefined),
    dialog: (
      <SortDialog
        sorting={sorting}
        rows={exercises.map((e) => ({ key: e.key, name: e.exercise.name, detail: detail(e) }))}
        onMove={(key, to) => run(stepsTo(keys, key, to))}
        onClose={close}
      />
    ),
  };
}
