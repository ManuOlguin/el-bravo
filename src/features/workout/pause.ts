/**
 * Pausas de un entrenamiento en vivo. El tiempo en pausa no cuenta en la duración (decisión del dueño).
 * Funciones puras. No importa nada de `state.ts`: lo usan el reductor y la lectura del estado en vivo.
 */
export type Pause = { atMs: number; resumedAtMs: number | null };

function isPause(p: unknown): p is Pause {
  const x = p as Partial<Pause> | null;
  if (!x || typeof x.atMs !== "number" || !Number.isFinite(x.atMs)) return false;
  return x.resumedAtMs === null || (typeof x.resumedAtMs === "number" && Number.isFinite(x.resumedAtMs) && x.resumedAtMs >= x.atMs);
}

/** Lo guardado puede venir de una versión sin pausas o estar roto: queda solo lo que sirve, en orden, y a lo sumo la última abierta. */
export function cleanPauses(raw: unknown): Pause[] {
  if (!Array.isArray(raw)) return [];
  const list = raw.filter(isPause).map((p) => ({ atMs: p.atMs, resumedAtMs: p.resumedAtMs })).sort((a, b) => a.atMs - b.atMs);
  return list.filter((p, i) => p.resumedAtMs !== null || i === list.length - 1);
}

export const pausesOf = (d: { pauses?: Pause[] }): Pause[] => d.pauses ?? [];

/** La pausa abierta, si la hay: siempre es la última. */
export function openPause(pauses: Pause[]): Pause | null {
  const last = pauses.at(-1);
  return last && last.resumedAtMs === null ? last : null;
}

export const isPaused = (d: { pauses?: Pause[] }): boolean => openPause(pausesOf(d)) !== null;

/** Milisegundos en pausa entre `fromMs` y `toMs`. Una pausa abierta, o que sigue después de `toMs`, cuenta hasta `toMs`. */
export function pausedMs(pauses: Pause[], fromMs: number, toMs: number): number {
  let total = 0;
  // `cursor`: hasta dónde ya se contó. Dos pausas encimadas (las hicieron dos pestañas) no se cuentan dos veces.
  let cursor = fromMs;
  for (const p of [...pauses].sort((a, b) => a.atMs - b.atMs)) {
    const start = Math.max(p.atMs, cursor);
    const end = Math.min(p.resumedAtMs ?? toMs, toMs);
    if (end > start) {
      total += end - start;
      cursor = end;
    }
  }
  return total;
}

/** Tiempo entrenado desde el inicio hasta `untilMs`, sin las pausas. */
export const activeMs = (startedAtMs: number, pauses: Pause[], untilMs: number): number =>
  Math.max(0, untilMs - startedAtMs - pausedMs(pauses, startedAtMs, untilMs));

/**
 * Devuelve la misma lista si ya estaba en pausa. Si el reloj del teléfono fue para atrás, la pausa nueva empieza después de la
 * anterior: la lista queda en orden y la abierta es siempre la última.
 */
export function addPause(pauses: Pause[], nowMs: number): Pause[] {
  if (openPause(pauses)) return pauses;
  const last = pauses.at(-1)?.resumedAtMs;
  return [...pauses, { atMs: last == null ? nowMs : Math.max(nowMs, last + 1), resumedAtMs: null }];
}

/** Devuelve la misma lista si no estaba en pausa. */
export function closePause(pauses: Pause[], nowMs: number): Pause[] {
  const open = openPause(pauses);
  return open ? [...pauses.slice(0, -1), { atMs: open.atMs, resumedAtMs: Math.max(open.atMs, nowMs) }] : pauses;
}

/** Une lo de esta pestaña con lo de otra: se juntan por su inicio, cerrada le gana a abierta y, si las dos cerraron, vale la que cerró antes. */
export function mergePauses(mine: Pause[], theirs: Pause[]): Pause[] {
  const byStart = new Map<number, Pause>();
  for (const p of [...mine, ...theirs]) {
    const seen = byStart.get(p.atMs);
    if (!seen || (p.resumedAtMs !== null && (seen.resumedAtMs === null || p.resumedAtMs < seen.resumedAtMs))) byStart.set(p.atMs, p);
  }
  return cleanPauses([...byStart.values()]);
}

export const samePauses = (a: Pause[], b: Pause[]): boolean =>
  a.length === b.length && a.every((p, i) => p.atMs === b[i].atMs && p.resumedAtMs === b[i].resumedAtMs);
