/** Quién puede qué en un grupo. Puro: las pantallas lo usan para mostrar opciones y el servidor para decidir. */
export type GroupPerson = { userId: string; role: "admin" | "member" | null };
export type GroupRules = { ownerId: string | null; membersCanInvite: boolean };

export function isGroupOwner(g: GroupRules, userId: string): boolean {
  return g.ownerId !== null && g.ownerId === userId;
}

export function canInvite(g: GroupRules, actor: GroupPerson): boolean {
  return actor.role === "admin" || (actor.role === "member" && g.membersCanInvite);
}

/** Al dueño no lo saca nadie; a un admin, solo el dueño. */
export function canKick(g: GroupRules, actor: GroupPerson, target: GroupPerson): boolean {
  if (actor.role !== "admin" || actor.userId === target.userId || isGroupOwner(g, target.userId)) return false;
  return target.role !== "admin" || isGroupOwner(g, actor.userId);
}

/** El dueño siempre es admin. Quitar el admin a otro es del dueño; renunciar al propio, de cada uno. */
export function canSetRole(g: GroupRules, actor: GroupPerson, target: GroupPerson, role: "admin" | "member"): boolean {
  if (actor.role !== "admin" || isGroupOwner(g, target.userId)) return false;
  if (target.role === "admin" && role === "member") return isGroupOwner(g, actor.userId) || actor.userId === target.userId;
  return true;
}

/** Dejar de ser admin uno mismo: el dueño no puede (antes pasa el grupo), y siempre queda alguno. */
export function canStepDown(g: GroupRules & { members: { userId: string; role: "admin" | "member" }[] }, userId: string): boolean {
  const me = g.members.find((m) => m.userId === userId);
  return !!me && canSetRole(g, me, me, "member") && g.members.some((m) => m.role === "admin" && m.userId !== userId);
}

/** Con la temporada cerrada: publicada, o si es a un admin, solo el dueño. */
export function canDisqualifyClosed(g: GroupRules, actor: GroupPerson, target: GroupPerson, season: { published: boolean }): boolean {
  if (actor.role !== "admin") return false;
  if (isGroupOwner(g, actor.userId)) return true;
  return !season.published && target.role !== "admin" && !isGroupOwner(g, target.userId);
}

/** Devolver los puntos: lo mismo que anularlos, salvo que los haya anulado el dueño de hoy. Ahí, solo él. */
export function canRestorePoints(g: GroupRules, actor: GroupPerson, target: GroupPerson, season: { published: boolean }, annulledByOwner: boolean): boolean {
  return canDisqualifyClosed(g, actor, target, season) && (!annulledByOwner || isGroupOwner(g, actor.userId));
}

/** A quién pasa el grupo si no se elige: el admin más antiguo; si no hay, el miembro más antiguo. */
export function defaultSuccessor<T extends { userId: string; role: "admin" | "member"; joinedAt: Date }>(others: T[]): T | null {
  const sorted = [...others].sort(
    (a, b) => Number(b.role === "admin") - Number(a.role === "admin") || a.joinedAt.getTime() - b.joinedAt.getTime() || a.userId.localeCompare(b.userId)
  );
  return sorted[0] ?? null;
}

/** A quiénes de los que ya no compiten les puede devolver los puntos. Quien fue expulsado no está en `members`. */
export function restorableIds(
  g: GroupRules & { members: { userId: string; role: "admin" | "member" }[] },
  actor: GroupPerson,
  inactive: { userId: string; state: "active" | "left" | "disqualified"; annulledByOwner?: boolean }[],
  season: { published: boolean }
): string[] {
  const roleOf = (id: string) => g.members.find((m) => m.userId === id)?.role ?? null;
  return inactive
    .filter((r) => r.state === "disqualified" && canRestorePoints(g, actor, { userId: r.userId, role: roleOf(r.userId) }, season, !!r.annulledByOwner))
    .map((r) => r.userId);
}
