/** Lógica pura de "Tus temporadas" en Inicio. Los datos ya vienen filtrados por `standingsView`. */
import { joinNames } from "@/src/components/game/reactions";
import type { Outside } from "@/src/components/game/season-copy";
import type { Who } from "@/src/components/ui/who";
import { duelRivals } from "@/src/features/workout/celebration";
import type { MiniStanding } from "@/src/features/workout/types";
import type { ViewRow } from "@/src/server/seasons/visibility";

export function firstName(name: string | null | undefined): string {
  const n = name?.trim();
  return n ? n.split(/\s+/)[0] : "";
}

/** `name`: el de pila. `gap` > 0: va adelante tuyo; 0: empatan; < 0: va atrás. */
export type Rival = { who: Who; name: string; points: number; gap: number };

/** Contra quiénes va el duelo, con la misma regla que el festejo (`duelRivals`). `rows` viene por puesto, de `standingsView`. */
export function rivalsOf(rows: ViewRow[], meId: string): Rival[] {
  const seen = rows.filter((r): r is MiniStanding => r.points !== null);
  const me = seen.find((r) => r.userId === meId);
  if (!me) return [];
  return duelRivals(seen, meId).map(({ who, points }) => {
    const named = rows.find((r) => r.userId === who.id)?.hasProfile;
    return { who, name: named ? firstName(who.name) : who.name, points, gap: points - me.points };
  });
}

const tiedWith = (rivals: Rival[]) => joinNames(rivals.filter((r) => r.gap === 0).map((r) => r.name));

/** "Estás a 110 de Nacho." El módulo la muestra solo cuando no hay duelo. */
export function seasonPhrase(input: { rivals: Rival[]; alone: boolean }): string {
  if (input.alone) return "Sos el único en la tabla.";
  const tied = tiedWith(input.rivals);
  if (tied) return `Empatás con ${tied}.`;
  const [first, second] = input.rivals.filter((r) => r.gap > 0);
  if (!first) return "Vas primero.";
  return `Estás a ${first.gap} de ${first.name}${second ? ` y a ${second.gap} de ${second.name}` : ""}.`;
}

/** Versión de una línea para las temporadas que no son la principal: "A 24 de Juli". */
export function compactPhrase(rivals: Rival[], alone: boolean): string {
  if (alone) return "Sos el único en la tabla";
  const tied = tiedWith(rivals);
  if (tied) return `Empatás con ${tied}`;
  const next = rivals.find((r) => r.gap > 0);
  return next ? `A ${next.gap} de ${next.name}` : "Vas primero";
}

/** Por qué no competís en una temporada en juego. `null`: competís. Sin fila todavía, el próximo recálculo te suma. */
export function outsideOf(member: { leftAt: Date | null; disqualifiedAt: Date | null } | undefined, hasRow: boolean): Outside | null {
  if (member?.disqualifiedAt) return "disqualified";
  if (member?.leftAt) return "left";
  return hasRow ? null : "pending";
}

export type MaskedInput = {
  mode: "chase" | "hidden";
  /** Quien tenés arriba. Solo en `chase`. */
  above: { name: string; gap: number } | null;
  weekDays: number;
  goal: number;
  /** Nadie más en la tabla. */
  alone: boolean;
};

const daysOf = (o: MaskedInput) => `${o.weekDays} de ${o.goal} ${o.goal === 1 ? "día" : "días"} esta semana`;

/** La frase de una temporada con puntos tapados. Dice lo que ya pasó, y de los demás solo la distancia con el de arriba. */
export function maskedPhrase(o: MaskedInput): string {
  if (o.mode === "hidden") return o.weekDays >= o.goal ? "Ya cumpliste tu semana." : `Llevás ${daysOf(o)}.`;
  if (!o.above) return o.alone ? "Sos el único en la tabla." : "Vas primero.";
  return o.above.gap === 0 ? `Empatás con ${o.above.name}.` : `Estás a ${o.above.gap} de ${o.above.name}.`;
}

/** Una línea, para las temporadas que no son la principal. */
export function maskedShortPhrase(o: MaskedInput): string {
  if (o.mode === "hidden") return o.weekDays >= o.goal ? "Semana cumplida" : daysOf(o);
  if (!o.above) return o.alone ? "Sos el único en la tabla" : "Vas primero";
  return o.above.gap === 0 ? `Empatás con ${o.above.name}` : `A ${o.above.gap} de ${o.above.name}`;
}
