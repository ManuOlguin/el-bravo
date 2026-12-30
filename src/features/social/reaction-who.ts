/** Las filas y los filtros de "quién reaccionó". Puro. */
import type { ReactionEmoji, ReactionSummary, ReactionUser } from "@/src/server/social/reaction-types";

export type WhoRow = { user: ReactionUser; you: boolean; emojis: ReactionEmoji[] };

/** Una fila por persona, con lo que puso. Vos primero; el resto, en el orden del resumen. Con `only`, solo quienes pusieron ese emoji. */
export function whoRows(summary: ReactionSummary, viewerId: string, only: ReactionEmoji | null = null): WhoRow[] {
  const rows = new Map<string, WhoRow>();
  for (const s of summary) {
    if (only && s.emoji !== only) continue;
    for (const u of s.users) {
      const row = rows.get(u.id) ?? { user: u, you: u.id === viewerId, emojis: [] };
      rows.set(u.id, row);
      row.emojis.push(s.emoji);
    }
  }
  return [...rows.values()].sort((a, b) => Number(b.you) - Number(a.you));
}

export type WhoFilter = { emoji: ReactionEmoji | null; count: number };

/** "Todas" con cuántas personas reaccionaron, y cada emoji con las suyas. */
export function whoFilters(summary: ReactionSummary): WhoFilter[] {
  const people = new Set(summary.flatMap((s) => s.users.map((u) => u.id)));
  return [{ emoji: null, count: people.size }, ...summary.map((s) => ({ emoji: s.emoji, count: s.count }))];
}
