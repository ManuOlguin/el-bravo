/**
 * Qué ve cada quien de la tabla de una temporada (R5). Puro: sin base y sin "server-only".
 * Lo que el modo tapa sale en `null`: nunca viaja para esconderse después.
 */
import type { Who } from "@/src/components/ui/who";
import { hasProfile, personName, toWho } from "@/src/lib/person";
import type { ScoringEffect, StandingRow, StandingState } from "@/src/server/scoring/types";

export type PointsVisibility = "all" | "chase" | "hidden";
export type ViewRow = {
  userId: string;
  /** Con `personName` ya aplicado y `you` puesto para quien mira. */
  who: Who;
  /** Falso para una cuenta eliminada: la fila no lleva link. */
  hasProfile: boolean;
  state: StandingState;
  /** Los puntos los anuló quien hoy es dueño del grupo: solo él los devuelve. Llega solo a un admin. */
  annulledByOwner?: true;
  /** `null` cuando el modo lo tapa. */
  rank: number | null;
  points: number | null;
  /** Se ven siempre: días de esta semana y semanas cumplidas de la temporada. */
  weekDays: number;
  /** Una entrada por semana empezada, en orden. La última es la semana en curso, salvo que la temporada haya terminado. */
  weeksMet: boolean[];
  /** Días totales en la temporada: propios siempre; ajenos solo cuando se ven los puntos de todos. */
  totalDays: number | null;
  /** Los demás números de la tabla final, con la misma regla que `totalDays`. */
  stats: { weeksGoalMet: number; bestStreak: number; currentStreak: number; minutes: number; activities: number } | null;
};
export type StandingsView = {
  mode: PointsVisibility;
  /** `true` cuando quien mira ve todo, sea cual sea el modo: resultados publicados, o abiertos por un admin que mira. */
  revealed: boolean;
  /** `true` cuando quien mira no puede ver nada: terminó y no se publicó, o no es del grupo. No trae filas. */
  sealed: boolean;
  /** Cuántas semanas tiene la temporada. */
  totalWeeks: number;
  me: ViewRow | null;
  /** En `chase`, quien tenés inmediatamente arriba, destapado, con la diferencia. */
  above: { row: ViewRow; gap: number } | null;
  /** En `all`, por puesto. En `chase` y `hidden`, por nombre. */
  rows: ViewRow[];
  inactive: ViewRow[];
};
export type PersonWeeks = { weekDays: number; weeksMet: boolean[] };

/** `open`: en juego. `sealed`: terminó y quien mira no puede ver nada. `revealed`: se ve todo. */
export type Phase = "open" | "sealed" | "revealed";

/** `closed`: tiene los resultados congelados. Una reabierta no los tiene, diga lo que diga el resto: por eso se mira antes. */
export function seasonPhase(s: { ended: boolean; closed: boolean; published: boolean; opened: boolean; viewerIsAdmin: boolean }): Phase {
  if (!s.ended) return "open";
  if (!s.closed) return "sealed";
  if (s.published) return "revealed";
  return s.opened && s.viewerIsAdmin ? "revealed" : "sealed";
}

export const sealedView = (mode: PointsVisibility, totalWeeks: number): StandingsView => ({
  mode,
  revealed: false,
  sealed: true,
  totalWeeks,
  me: null,
  above: null,
  rows: [],
  inactive: [],
});

const personOf = (r: StandingRow) => ({ id: r.userId, name: r.name, photoUrl: r.photoUrl, deletedAt: r.deletedAt });
const byName = (a: StandingRow, b: StandingRow) =>
  personName(personOf(a)).localeCompare(personName(personOf(b)), "es") || a.userId.localeCompare(b.userId);
const NO_WEEKS: PersonWeeks = { weekDays: 0, weeksMet: [] };

/** A quién tiene inmediatamente arriba. Con el mismo puesto también cuenta: la diferencia es 0 y la pantalla dice "empate". */
export function aboveOf(active: StandingRow[], userId: string): StandingRow | undefined {
  const mine = active.find((r) => r.userId === userId);
  return mine && active.filter((r) => r.userId !== userId && r.rank <= mine.rank).sort((a, b) => b.rank - a.rank || byName(a, b))[0];
}

export function buildStandingsView(input: {
  mode: PointsVisibility;
  phase: Phase;
  viewerId: string;
  totalWeeks: number;
  active: StandingRow[];
  inactive: StandingRow[];
  weeks: Map<string, PersonWeeks>;
  /** A quiénes les anuló los puntos el dueño de hoy. */
  annulledByOwner?: ReadonlySet<string>;
}): StandingsView {
  const { mode, phase, viewerId, totalWeeks, active, inactive, weeks, annulledByOwner } = input;
  if (phase === "sealed") return sealedView(mode, totalWeeks);

  const revealed = phase === "revealed";
  const open = revealed || mode === "all";
  const mine = active.find((r) => r.userId === viewerId);
  const rival = !open && mode === "chase" ? aboveOf(active, viewerId) : undefined;

  const toRow = (r: StandingRow): ViewRow => {
    const person = personOf(r);
    const state = r.state ?? "active";
    const own = r.userId === viewerId;
    const uncovered = open || own || r.userId === rival?.userId;
    return {
      userId: r.userId,
      who: toWho(person, viewerId),
      hasProfile: hasProfile(person),
      state,
      ...(annulledByOwner?.has(r.userId) ? { annulledByOwner: true as const } : {}),
      rank: state === "active" && (open || (mode === "chase" && uncovered)) ? r.rank : null,
      points: state !== "disqualified" && uncovered ? r.points : null,
      ...(weeks.get(r.userId) ?? NO_WEEKS),
      totalDays: open || own ? r.daysTrained : null,
      stats:
        open || own
          ? { weeksGoalMet: r.weeksGoalMet, bestStreak: r.bestStreak, currentStreak: r.currentStreak, minutes: r.minutes, activities: r.activities }
          : null,
    };
  };

  const rows = (open ? active : [...active].sort(byName)).map(toRow);
  const out = [...inactive]
    .sort((a, b) => Number(a.state === "disqualified") - Number(b.state === "disqualified") || byName(a, b))
    .map(toRow);
  const rivalRow = rival && rows.find((r) => r.userId === rival.userId);
  return {
    mode,
    revealed,
    sealed: false,
    totalWeeks,
    me: [...rows, ...out].find((r) => r.userId === viewerId) ?? null,
    above: mine && rival && rivalRow ? { row: rivalRow, gap: Math.max(0, rival.points - mine.points) } : null,
    rows,
    inactive: out,
  };
}

/**
 * Los efectos de un entrenamiento como los puede ver quien lo cargó. En `hidden`, sin puesto. Con la temporada terminada
 * y sin publicar, tampoco el total: queda solo la diferencia, que es lo que se festeja.
 */
export function viewEffect(e: ScoringEffect, mode: PointsVisibility, phase: Phase): ScoringEffect {
  if (phase === "revealed" || (phase === "open" && mode !== "hidden")) return e;
  const masked = { ...e, rankBefore: null, rankAfter: 0 };
  if (phase === "open") return masked;
  const gained = e.totalAfter - e.totalBefore;
  return { ...masked, totalBefore: Math.max(0, -gained), totalAfter: Math.max(0, gained) };
}

/** ¿Se ven los puntos que otra persona sumó con un entrenamiento? Los propios se ven siempre. */
export function othersPointsVisible(mode: PointsVisibility, phase: Phase): boolean {
  return phase === "revealed" || (phase === "open" && mode === "all");
}
