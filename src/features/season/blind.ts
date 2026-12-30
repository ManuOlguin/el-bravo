type Row = { who: { id: string; you?: boolean } };

/** Los puntos de los demás están tapados: la tabla no tiene orden ni puestos que mostrar. */
export const isBlind = (board: { mode: string; revealed: boolean }) => board.mode !== "all" && !board.revealed;

/** Cómo se reparte la tabla tapada: quien tenés arriba, vos y los demás en el orden que vino (por nombre). */
export function blindRows<R extends Row>(board: { rows: R[]; above: { userId: string; gap: number } | null }): { above: R | null; me: R | null; others: R[] } {
  const me = board.rows.find((r) => r.who.you) ?? null;
  const above = (board.above && board.rows.find((r) => r.who.id === board.above!.userId)) || null;
  return { above, me, others: board.rows.filter((r) => r !== me && r !== above) };
}

/** Los mismos, con vos primero: la hoja "Los N". Quien tenés arriba queda en su lugar por nombre. */
export function meFirst<R extends Row>(rows: R[]): R[] {
  return [...rows.filter((r) => r.who.you), ...rows.filter((r) => !r.who.you)];
}
