import { ordinal } from "@/src/features/season/board";
import { personName } from "@/src/lib/person";
import { plural } from "@/src/lib/plural";
import type { AwardChange, ResultChange } from "@/src/server/scoring/disqualify";

/** Quiénes de los que compiten quedan distinto, con lo que tenían antes. */
export function changedRows({ before, after }: ResultChange): { userId: string; text: string; was: string }[] {
  const old = new Map(before.map((r) => [r.userId, r]));
  return after.flatMap((r) => {
    const b = old.get(r.userId);
    if (r.rank === null || !b || b.rank === null || (b.rank === r.rank && b.points === r.points)) return [];
    return [{ userId: r.userId, text: `${ordinal(r.rank)} ${personName({ id: r.userId, name: r.name })}, ${plural(r.points, "punto", "puntos")}`, was: `Antes, ${ordinal(b.rank)} con ${b.points}` }];
  });
}

const list = new Intl.ListFormat("es-AR", { type: "conjunction" });

/** Los premios que cambiaron de manos. */
export function awardLines(awards: AwardChange[]): string[] {
  return awards.map((a) => `«${a.name}» queda ${a.winners.length ? `para ${list.format(a.winners.map((w) => personName({ id: w.userId, name: w.name })))}` : "sin ganador"}`);
}
