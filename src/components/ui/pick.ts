/** Elige siempre lo mismo para la misma clave (FNV-1a): el tono de una cara, el color y la figura de una portada. */
export function pickIndex(key: string, salt: string, count: number): number {
  let x = 2166136261;
  for (const ch of salt + key) x = Math.imul(x ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return ((x ^ (x >>> 15)) >>> 0) % count;
}
