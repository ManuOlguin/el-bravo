/** Orden y textos de la lista de rutinas (puros, es-AR). Las fechas son locales, "YYYY-MM-DD". */
import type { MuscleWeight } from "@/src/components/game";
import { nextRoutine, type RoutineUse } from "./next";

export type RoutineCardView = {
  id: string;
  name: string;
  exerciseCount: number;
  setCount: number;
  muscles: MuscleWeight[];
  visibility: "private" | "public";
  uses: number;
  lastUsedOn: string | null;
  usualMinutes: number | null;
  shareUrl: string | null;
};

const DAY_MS = 86_400_000;
const daysAgo = (date: string, today: string) => Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / DAY_MS));

export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function agoLabel(lastUsedOn: string | null, today: string): string {
  if (!lastUsedOn) return "todavía no la hiciste";
  const n = daysAgo(lastUsedOn, today);
  return n === 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
}

/** Primero la que está en curso; después la que toca, la misma que propone Inicio. */
export function orderRoutines<T extends RoutineUse & { id: string }>(list: T[], liveId: string | null, today: string): T[] {
  const nextId = nextRoutine(list, today)?.id;
  const rank = (r: T) => (r.id === liveId ? 0 : r.id === nextId ? 1 : !r.lastUsedOn ? 3 : daysAgo(r.lastUsedOn, today) === 0 ? 4 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || (a.lastUsedOn ?? "").localeCompare(b.lastUsedOn ?? ""));
}

export function posterReason(r: { lastUsedOn: string | null }, live: { setsDone: number; setsTotal: number } | null, today: string): string {
  if (live) return `En curso, ${live.setsDone} de ${live.setsTotal} series`;
  const ago = agoLabel(r.lastUsedOn, today);
  return r.lastUsedOn && ago !== "hoy" ? `Te toca, fue ${ago}` : capitalize(ago);
}
