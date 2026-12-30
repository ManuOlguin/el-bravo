/** Lleva el foco al primer campo con error, cuando ya se dibujó. `ids` va en el orden de la pantalla. */
export function focusFirst(ids: readonly string[], errors: Record<string, unknown>): void {
  const id = ids.find((k) => errors[k]);
  if (id) requestAnimationFrame(() => document.getElementById(id)?.focus());
}
