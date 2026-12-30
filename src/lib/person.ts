/**
 * Cómo se nombra a una persona. Todo lo que muestra un nombre pasa por acá: así una cuenta eliminada
 * dice lo mismo en todos lados y nadie arma un link a un perfil que no existe.
 */
import type { Who } from "@/src/components/ui/who";

export type PersonLike = { id: string; name: string | null; photoUrl?: string | null; deletedAt?: Date | null };

/** "Cuenta eliminada" si `deletedAt`; si no, el nombre o "Usuario". */
export function personName(u: PersonLike): string {
  if (u.deletedAt) return "Cuenta eliminada";
  return u.name?.trim() || "Usuario";
}

/** Falso para una cuenta eliminada: su fila no lleva link. */
export function hasProfile(u: PersonLike): boolean {
  return !u.deletedAt;
}

/** Iniciales de las dos primeras palabras que empiezan con una letra: "Lucía “Lu” Benítez" → "LB". */
function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  const letters = words.length ? words.slice(0, 2).map((w) => [...w][0]) : [[...name][0]];
  return letters.join("").toLocaleUpperCase("es-AR");
}

/** `Who` para las piezas. Una cuenta eliminada va sin foto y sin iniciales. */
export function toWho(u: PersonLike, viewerId?: string): Who {
  const name = personName(u);
  return {
    id: u.id,
    name,
    initials: u.deletedAt ? "" : initialsOf(name),
    photoUrl: u.deletedAt ? null : (u.photoUrl ?? null),
    ...(viewerId === u.id ? { you: true } : {}),
  };
}
