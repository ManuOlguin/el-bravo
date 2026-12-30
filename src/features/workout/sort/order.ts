/** Las cuentas de ordenar ejercicios. Sin DOM. */

/** Un paso de `moveExercise`: el reductor mueve de a un lugar. */
export type Step = { key: string; dir: -1 | 1 };

/** La lista con `key` en el lugar `to` (desde 0). */
export function moved(keys: string[], key: string, to: number): string[] {
  const rest = keys.filter((k) => k !== key);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, key);
  return rest;
}

/** Los pasos para llevar `key` al lugar `to`. */
export function stepsTo(keys: string[], key: string, to: number): Step[] {
  const from = keys.indexOf(key);
  if (from < 0) return [];
  const goal = Math.max(0, Math.min(to, keys.length - 1));
  return Array.from({ length: Math.abs(goal - from) }, () => ({ key, dir: goal > from ? 1 : -1 }));
}

/**
 * Los pasos para volver al orden `before` ("Deshacer"). Lo que se haya quitado mientras tanto no vuelve; lo que se
 * haya agregado queda después.
 */
export function stepsBack(now: string[], before: string[]): Step[] {
  const steps: Step[] = [];
  let keys = now;
  before
    .filter((k) => now.includes(k))
    .forEach((key, i) => {
      steps.push(...stepsTo(keys, key, i));
      keys = moved(keys, key, i);
    });
  return steps;
}

/** A qué lugar cae una fila cuyo borde de arriba está en `y`. */
export const slotAt = (y: number, step: number, count: number) => Math.max(0, Math.min(count - 1, Math.round(y / step)));

/** Cuánto correr la lista por cuadro con el dedo cerca de un borde: más rápido cuanto más cerca. Negativo, hacia arriba. */
export function edgeSpeed(y: number, top: number, bottom: number, zone = 56, max = 12): number {
  const pull = (depth: number) => Math.ceil(Math.min(1, depth / zone) * max);
  if (y < top + zone) return -pull(top + zone - y);
  if (y > bottom - zone) return pull(y - (bottom - zone));
  return 0;
}

/**
 * Dónde va la lista para que la fila `index` aparezca bajo el dedo: cuánto aire dejar arriba o cuánto correrla.
 * `fingerY` se mide desde el borde de arriba de la caja que la contiene, de alto `box`.
 */
export function placeUnder(fingerY: number, index: number, step: number, count: number, box: number): { pad: number; scroll: number } {
  const want = fingerY - (index + 0.5) * step;
  const room = Math.max(0, box - count * step);
  return want >= 0 ? { pad: Math.min(want, room), scroll: 0 } : { pad: 0, scroll: Math.min(-want, Math.max(0, count * step - box)) };
}

/** El aviso al terminar. */
export const movedText = (name: string, place: number) => `${name} quedó en el lugar ${place}.`;
