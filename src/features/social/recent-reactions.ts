/**
 * Reacciones usadas hace poco: por dispositivo, en `localStorage`, como los ejercicios recientes
 * (`src/features/exercises/recent.ts`). Todo acceso con try/catch. Son una comodidad: perderlas no importa.
 */
import { isReactionEmoji } from "@/src/server/social/reaction-types";

export const RECENT_REACTIONS_KEY = "elbravo:recent-reactions";
/** Las que entran en un renglón de la grilla a 320 px. */
export const RECENT_REACTIONS_MAX = 6;

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/** Las nuevas van primero (en el orden dado), sin duplicados, con tope de `max`. */
export function mergeRecent(prev: string[], emojis: string[], max = RECENT_REACTIONS_MAX): string[] {
  return [...new Set([...emojis, ...prev])].slice(0, max);
}

/** Solo emojis del catálogo: si uno sale del catálogo, deja de ofrecerse. */
export function readRecent(storage: KV | null | undefined): string[] {
  try {
    const raw = storage?.getItem(RECENT_REACTIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isReactionEmoji).slice(0, RECENT_REACTIONS_MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(emojis: string[], storage: KV | null | undefined): string[] {
  const next = mergeRecent(readRecent(storage), emojis);
  try {
    storage?.setItem(RECENT_REACTIONS_KEY, JSON.stringify(next));
  } catch {
    // Modo privado o sin espacio.
  }
  return next;
}

function browserStorage(): KV | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const recentReactions = {
  get: () => readRecent(browserStorage()),
  push: (emojis: string[]) => pushRecent(emojis, browserStorage()),
};
