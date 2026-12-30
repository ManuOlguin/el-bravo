/** Segundo, primero, tercero. Con empates manda el lugar en la lista; la medalla lleva el puesto real. */
export function podiumOrder<T>(entries: T[]): { entry: T; step: 1 | 2 | 3 }[] {
  return ([2, 1, 3] as const).flatMap((step) => (step <= entries.length ? [{ entry: entries[step - 1], step }] : []));
}
