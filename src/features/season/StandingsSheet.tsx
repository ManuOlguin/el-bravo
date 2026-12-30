"use client";

import { StandingRow, WeekStripLegend } from "@/src/components/game";
import { Sheet } from "@/src/components/ui";
import { InactiveRows, type InactiveProps } from "@/src/features/group/InactiveRows";
import { plural } from "@/src/lib/plural";
import { isBlind, meFirst } from "./blind";
import type { Board, BoardRow } from "./board";

/** Todos los que compiten, con sus semanas, y al final quienes ya no. Tocar a alguien abre sus números; con los puntos tapados, su perfil. */
export function StandingsSheet({ open, onClose, board, onPick, ...inactive }: { open: boolean; onClose(): void; board: Board; onPick(userId: string): void } & Omit<InactiveProps, "onPick">) {
  const blind = isBlind(board);
  const ranked = !blind && board.rows.every((r) => r.rank !== null);
  const List = ranked ? "ol" : "ul";
  const row = (r: BoardRow) => (
    <StandingRow
      key={r.userId}
      row={r}
      weeklyGoal={0}
      hideWeek
      showRank={ranked}
      marks={r.weeks.map((w) => w.state)}
      caption={r.totalDays === null ? undefined : plural(r.totalDays, "día", "días")}
      {...(blind && !r.who.you ? { href: r.hasProfile ? `/u/${r.userId}` : undefined } : { onSelect: () => onPick(r.userId) })}
    />
  );
  return (
    <Sheet open={open} onClose={onClose} title={board.rows.length === 1 ? "La tabla" : `Los ${board.rows.length}`}>
      {blind ? null : <p className="mb-1.5 text-ui-sm text-fg-muted">Cada marca es una semana. Tocá a alguien para ver sus números.</p>}
      <WeekStripLegend />
      <List className="mt-2.5 grid grid-cols-1 gap-2">{(blind ? meFirst(board.rows) : board.rows).map(row)}</List>
      <InactiveRows rows={board.inactive} onPick={onPick} {...inactive} />
    </Sheet>
  );
}
