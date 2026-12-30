/** Cuánto se corre la fila: el botón (100 px) y el aire que lo separa. En px: el botón no crece con la letra. */
export const REVEAL = 106;
/** Menos que esto es un toque. */
export const SLOP = 10;
/** Desde acá hasta el borde manda el teléfono: en Android, "atrás" sale de los dos lados. */
export const EDGE = 30;
/** px por ms: desde acá es un envión y alcanza aunque sea corto. */
const FLICK = 0.4;
/** El envión se mide con lo último que hizo el dedo. */
const FLICK_MS = 80;

type Gesture = { x: number; y: number; open: boolean; mine: boolean; at: number; trail: { x: number; t: number }[] };

/**
 * Deslizar una fila, sin DOM. `down` al apoyar, `move` al mover, `up` al levantar, `cancel` si el teléfono se queda con
 * el dedo. `move` devuelve dónde va la fila, o `null` si el gesto no es de ella; `up` y `cancel`, si queda abierta, o
 * `null` si nunca se movió. Para qué lado va se decide una sola vez, con los primeros píxeles.
 */
export function swipe() {
  let g: Gesture | null = null;
  const end = (open: (g: Gesture) => boolean) => {
    const was = g;
    g = null;
    return was?.mine ? open(was) : null;
  };
  return {
    down({ x, y, t, open, width }: { x: number; y: number; t: number; open: boolean; width: number }) {
      g = x < EDGE || x > width - EDGE ? null : { x, y, open, mine: false, at: open ? -REVEAL : 0, trail: [{ x, t }] };
    },
    move(x: number, y: number, t: number): number | null {
      if (!g) return null;
      if (!g.mine) {
        const dx = x - g.x;
        const dy = y - g.y;
        if (Math.hypot(dx, dy) < SLOP) return null;
        if (Math.abs(dx) <= Math.abs(dy) || (dx > 0 && !g.open)) {
          g = null;
          return null;
        }
        // Se cuenta desde acá: así la fila no arranca de un salto.
        g.mine = true;
        g.x = x;
      }
      g.trail = [...g.trail.filter((p) => t - p.t <= FLICK_MS), { x, t }];
      g.at = Math.max(-REVEAL, Math.min(0, (g.open ? -REVEAL : 0) + x - g.x));
      return g.at;
    },
    up: (t: number) =>
      end(({ at, trail }) => {
        const last = trail[trail.length - 1];
        const first = trail.find((p) => t - p.t <= FLICK_MS) ?? last;
        const speed = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
        return Math.abs(speed) >= FLICK ? speed < 0 : at < -REVEAL / 2;
      }),
    cancel: () => end(({ open }) => open),
    /** Este dedo está corriendo la fila. */
    held: () => g?.mine ?? false,
  };
}
