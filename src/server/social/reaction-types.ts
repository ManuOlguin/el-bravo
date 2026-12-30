// Tipos y constantes de reacciones (sin "server-only": los usa ReactionBar en el cliente).
import { catalogKey, emojiOfKey, isCatalogEmoji } from "./reaction-catalog";

/** Las cinco de siempre: la fila fija de la grilla. Son también las únicas claves con nombre en la base. */
export const REACTION_EMOJIS = ["💪", "🔥", "👏", "😂", "🫡"] as const;
/** Un emoji del catálogo (`reaction-catalog.ts`). */
export type ReactionEmoji = string;
export type ReactionUser = { id: string; name: string | null; photoUrl?: string | null };
export type ReactionSummary = { emoji: ReactionEmoji; count: number; mine: boolean; users: ReactionUser[] }[];

/** Emojis distintos que entran en un entrenamiento. Sumarse a uno que ya está siempre se puede. */
export const MAX_DISTINCT_REACTIONS = 12;
export const REACTION_CAP_MESSAGE = `Este entrenamiento ya tiene ${MAX_DISTINCT_REACTIONS} reacciones distintas. Sumate a una de las que están.`;

/**
 * La columna `Reaction.emoji` guarda una CLAVE ASCII, no el emoji literal (ver `reactionKey`).
 * Leé y escribí siempre con `emojiKey()` / `emojiFromKey()`.
 */
export function emojiKey(emoji: ReactionEmoji): string {
  const key = catalogKey(emoji);
  if (!key) throw new Error("Reacción fuera del catálogo");
  return key;
}

export function emojiFromKey(key: string): ReactionEmoji | null {
  return emojiOfKey(key);
}

export function isReactionEmoji(v: unknown): v is ReactionEmoji {
  return isCatalogEmoji(v);
}

/** Aplica un toggle a un resumen (para la UI optimista). Nada cambia de lugar: un emoji nuevo va al final. */
export function toggleInSummary(summary: ReactionSummary, emoji: ReactionEmoji, me: ReactionUser): ReactionSummary {
  const next = summary.map((s) => ({ ...s, users: [...s.users] }));
  const cur = next.find((s) => s.emoji === emoji);
  if (!cur) return [...next, { emoji, count: 1, mine: true, users: [me] }];
  if (cur.mine) {
    cur.count -= 1;
    cur.mine = false;
    cur.users = cur.users.filter((u) => u.id !== me.id);
    return next.filter((s) => s.count > 0);
  }
  cur.count += 1;
  cur.mine = true;
  cur.users.push(me);
  return next;
}

/**
 * El servidor ordena por cantidad; en pantalla, una ficha que se mueve cuando la tocás hace errar el toque siguiente.
 * Devuelve `next` con el orden que tenía `prev`; lo que no estaba va al final, en el orden del servidor.
 */
export function keepOrder(prev: ReactionSummary, next: ReactionSummary): ReactionSummary {
  const place = new Map(prev.map((s, i) => [s.emoji, i]));
  return next
    .map((s, i) => ({ s, at: place.get(s.emoji) ?? prev.length + i }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.s);
}
