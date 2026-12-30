import { plural } from "@/src/lib/plural";

export const countText = (n: number): string => (n === 0 ? "Sin rutinas públicas" : plural(n, "rutina", "rutinas"));

/** Para "Las de Nacho". */
export const firstName = (name: string | null | undefined): string => name?.trim().split(/\s+/)[0] || "esta persona";

/** Qué decir cuando no hay a quién mostrarle rutinas. `mineCount`: a cuántas personas seguís o tenés en tus grupos. */
export function emptyPeople(mineCount: number): { kind: "nobody" | "no-routines"; title: string; description: string } {
  if (mineCount === 0) {
    return { kind: "nobody", title: "Todavía no seguís a nadie", description: "Buscá a alguien arriba. Acá van a quedar las personas que seguís y las de tus grupos, con sus rutinas." };
  }
  const who = mineCount === 1 ? "Tu gente es 1 persona y no tiene" : `Tu gente son ${mineCount} personas y ninguna tiene`;
  return {
    kind: "no-routines",
    title: "Nadie de tu gente compartió una rutina",
    description: `${who} una rutina pública. Buscá a otra persona arriba, o pedile la suya a alguien: te la manda con un link.`,
  };
}
