/**
 * Lo que se marcó como leído desde que se abrió la app. Al volver atrás, Next muestra la lista tal como estaba guardada
 * de antes de entrar: sin esto, lo recién leído vuelve a figurar como nuevo.
 */
type Readable = { id: string; read: boolean };

const readHere = new Set<string>();

export function markReadHere(ids: string[]) {
  for (const id of ids) readHere.add(id);
}

/** No se pudo guardar: vuelven a figurar como nuevas. */
export function forgetReadHere(ids: string[]) {
  for (const id of ids) readHere.delete(id);
}

export function withReadHere<T extends Readable>(items: T[]): T[] {
  return items.map((i) => (!i.read && readHere.has(i.id) ? { ...i, read: true } : i));
}

/** Las que se leen al entrar a una: las reacciones de un mismo entrenamiento van juntas, igual que en `markRead`. */
export function readTogether<T extends { id: string; type: string; href: string }>(items: T[], item: T): string[] {
  if (item.type !== "reaction_received") return [item.id];
  return items.filter((i) => i.type === item.type && i.href === item.href).map((i) => i.id);
}
