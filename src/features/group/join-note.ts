import { personName } from "@/src/lib/person";
import { formatLocalDate } from "@/src/lib/time";
import type { GroupJoin } from "./page-data";

/** Qué se cuenta de quien entró con la temporada en juego. El puesto va solo el día en que entró. */
export function joinNote({ user, since, rank }: Pick<GroupJoin, "user" | "since" | "rank">, viewerId: string): string {
  const from = `desde el ${formatLocalDate(since)}`;
  if (user.id === viewerId) return `Entraste al grupo. Cuenta lo que entrenaste ${from}.`;
  const name = personName(user);
  return rank === null ? `${name} entró al grupo. Cuenta lo que entrenó ${from}.` : `${name} entró al grupo y arranca en el puesto ${rank}, con lo que entrenó ${from}.`;
}
