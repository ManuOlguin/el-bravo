/** Quién ve el entrenamiento recién guardado. `null` si todavía no lo ve nadie más. */
export function audienceText(names: string[], total: number): string | null {
  if (total <= 0 || names.length === 0) return null;
  if (total === 1) return `Lo ve ${names[0]}.`;
  if (names.length === 1) return `Lo ven ${names[0]} y ${total - 1} más.`;
  const [a, b] = names;
  return total === 2 ? `Lo ven ${a} y ${b}.` : `Lo ven ${a}, ${b} y ${total - 2} más.`;
}
