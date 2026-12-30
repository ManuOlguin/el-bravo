import { canDisqualifyClosed, restorableIds, type GroupPerson, type GroupRules } from "@/src/server/groups/permissions";

type Rows = { userId: string; state: "active" | "left" | "disqualified"; annulledByOwner?: boolean }[];

/**
 * A quiénes se les pueden anular los puntos y a quiénes devolver. Sale de la tabla y no de los miembros: quien se fue
 * o fue expulsado también cuenta. Con `live`, a quien compite se lo anula al expulsarlo. El permiso real lo comprueba la acción.
 */
export function pointActions(
  group: GroupRules & { members: { userId: string; role: "admin" | "member" }[] },
  actor: GroupPerson,
  board: { rows: Rows; inactive: Rows } | null,
  season: { published: boolean; live?: boolean }
): { annul: string[]; restore: string[] } {
  if (!board) return { annul: [], restore: [] };
  const role = new Map(group.members.map((m) => [m.userId, m.role]));
  const annul = [...(season.live ? [] : board.rows), ...board.inactive]
    .filter((r) => r.state !== "disqualified" && canDisqualifyClosed(group, actor, { userId: r.userId, role: role.get(r.userId) ?? null }, season))
    .map((r) => r.userId);
  return { annul, restore: restorableIds(group, actor, board.inactive, season) };
}
