/** La hoja "Entrenar": qué rutinas, en qué orden y con qué forma. Puro. Las fechas son locales, "YYYY-MM-DD". */
import type { MuscleWeight } from "@/src/components/game";
import { agoLabel, capitalize } from "@/src/features/routines/list";
import { nextRoutine, type RoutineUse } from "@/src/features/routines/next";

export type TrainRoutine = RoutineUse & { id: string; name: string; exerciseCount: number; muscles: MuscleWeight[] };

/** Primero la que toca, con la única regla de la app (`nextRoutine`). Las demás, como llegan: la usada más recientemente primero. */
export function orderForSheet<T extends RoutineUse & { id: string }>(list: T[], today: string): T[] {
  const next = nextRoutine(list, today);
  return next ? [next, ...list.filter((r) => r.id !== next.id)] : list;
}

/** Lo que dice cada portada debajo del nombre. */
export function sheetDetail(r: RoutineUse, first: boolean, today: string): string {
  const ago = agoLabel(r.lastUsedOn, today);
  return first && r.lastUsedOn && ago !== "hoy" ? "Te toca" : capitalize(ago);
}

/** Sin rutinas, el vacío; una, el afiche bajo; dos, lado a lado; tres o más, se deslizan. */
export type SheetShape = "empty" | "poster" | "pair" | "row";
export const sheetShape = (n: number): SheetShape => (n === 0 ? "empty" : n === 1 ? "poster" : n === 2 ? "pair" : "row");
