import type { Who } from "@/src/components/ui";
import { joinNames } from "./reactions";

export type DuelRival = { who: Who; points: number };
export type DuelInput = { me: number; rivals: DuelRival[]; before?: number; hideNumbers?: boolean };

/** Un renglón que no se parte: si no entra, se corta `name` y lo demás queda entero. */
export type DuelLine = { before?: string; name?: string; after?: string };

export type DuelView =
  | {
      kind: "duel";
      rival: Who;
      /** Vas adelante: tu cara a la derecha. */
      leading: boolean;
      /** Quienes empatan con vos y van dibujados a tu lado. */
      tied: Who[];
      headline: DuelLine;
      gap: number;
      /** La diferencia de antes, si la cifra tiene que contar. */
      from: number | null;
      row: { who?: Who; line: DuelLine } | null;
      /** `count`: solo la cifra. `cross`: cambian de lado. `arrive`: entra el próximo de adelante. */
      motion: "count" | "cross" | "arrive" | null;
    }
  | {
      kind: "tie";
      /** Con quiénes empatás. Vacío: vas primero en "Al de arriba", y de los demás no se sabe nada. */
      who: Who[];
      /** Nadie sumó: caras en la largada. */
      start: boolean;
      title: DuelLine;
      note: string | null;
      motion: "gather" | null;
    };

/** El nombre de pila. Una cuenta eliminada, que llega sin iniciales, va entera. */
const nameOf = (who: Who) => (who.initials ? who.name.trim().split(/\s+/)[0] : who.name);
const namesOf = (rivals: DuelRival[]) => {
  const names = rivals.map((r) => nameOf(r.who));
  return joinNames(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} más`] : names);
};

/**
 * Vos contra quien tenés adelante; si vas primero, contra quien te sigue. `null` sin rivales.
 * Con `hideNumbers`, de los demás no se usa nada, aunque lleguen: ni un nombre ni una diferencia.
 */
export function duelView({ me, rivals, before, hideNumbers = false }: DuelInput): DuelView | null {
  if (!rivals.length) return null;
  const above = rivals.filter((r) => r.points > me).sort((a, b) => a.points - b.points);
  const ahead = hideNumbers ? above.slice(0, 1) : above;
  const tied = rivals.filter((r) => r.points === me);
  const behind = hideNumbers ? [] : rivals.filter((r) => r.points < me).sort((a, b) => b.points - a.points);
  const target = ahead[0] ?? behind[0];
  const moved = before !== undefined && before < me;

  if (!target) {
    if (!tied.length) return { kind: "tie", who: [], start: false, title: { before: "Vas primero." }, note: null, motion: null };
    const start = me === 0 && !hideNumbers;
    return {
      kind: "tie",
      who: tied.slice(0, 3).map((r) => r.who),
      start,
      title: hideNumbers ? { before: "Empatás con ", name: namesOf(tied) } : { before: start ? "Nadie sumó todavía" : `Empatados en ${me}` },
      note: start ? "El primero que entrene pasa adelante." : null,
      motion: moved ? "gather" : null,
    };
  }

  const leading = !ahead.length;
  const name = nameOf(target.who);
  // Yendo primero, cambiás de lado si antes no lo ibas; si no, entra otro rival si dejaste atrás o alcanzaste al de antes.
  const turned = moved && [...ahead, ...tied, ...behind].some((r) => (leading ? r.points >= before : r.points > before && r.points <= me));
  return {
    kind: "duel",
    rival: target.who,
    leading,
    tied: tied.slice(0, 2).map((r) => r.who),
    headline: leading ? { before: tied.length ? "Le llevan a " : "Le llevás a ", name } : { name, after: tied.length ? " les lleva" : " te lleva" },
    gap: Math.abs(target.points - me),
    from: moved ? Math.abs(target.points - before) : null,
    row: rowOf({ me, ahead, tied, behind, hideNumbers }),
    motion: !moved ? null : !turned ? "count" : leading ? "cross" : "arrive",
  };
}

type Sides = { me: number; ahead: DuelRival[]; tied: DuelRival[]; behind: DuelRival[]; hideNumbers: boolean };

/** Un solo renglón: con quién empatás; si no, quien te sigue; si no, el segundo de tu lado. */
function rowOf({ me, ahead, tied, behind, hideNumbers }: Sides): { who?: Who; line: DuelLine } | null {
  if (tied.length) return { line: { before: "Empatás con ", name: namesOf(tied), after: hideNumbers ? undefined : ` en ${me}` } };
  const row = (r: DuelRival, after: string, start?: string) => ({ who: r.who, line: { before: start, name: nameOf(r.who), after } });
  if (ahead.length) {
    if (behind[0]) return row(behind[0], ` te sigue a ${me - behind[0].points}`);
    const other = ahead[1];
    if (!other) return null;
    return row(other, `${other.points === ahead[0].points ? " también te lleva " : " va más arriba, a "}${other.points - me}`);
  }
  const other = behind[1];
  if (!other) return null;
  const gap = me - other.points;
  return other.points === behind[0].points ? row(other, ` también viene a ${gap}`) : row(other, `, a ${gap}`, "Después viene ");
}
