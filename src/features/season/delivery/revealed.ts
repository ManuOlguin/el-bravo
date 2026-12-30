/** Si esta persona ya vio la entrega de una temporada, en este teléfono. */
const key = (seasonId: string) => `season-revealed:${seasonId}`;

export function wasRevealed(seasonId: string): boolean {
  try {
    return window.localStorage.getItem(key(seasonId)) === "1";
  } catch {
    return true; // Sin almacenamiento (modo privado) no insiste cada vez.
  }
}

export function markRevealed(seasonId: string): void {
  try {
    window.localStorage.setItem(key(seasonId), "1");
  } catch {
    /* Sin almacenamiento: no pasa nada. */
  }
}
