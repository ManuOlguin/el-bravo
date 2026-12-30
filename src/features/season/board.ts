/**
 * La tabla de la temporada, lista para dibujar. Puro: a cada fila de `standingsView` (contrato 5.5) le suma
 * sus semanas y el nombre corto. Lo que el modo tapa ya viene tapado: acá no se decide qué se ve.
 */
import type { WeekMark } from "@/src/components/game/types";
import { weekMarks } from "@/src/components/game/week";
import { plural } from "@/src/lib/plural";
import { weekKeysBetween } from "@/src/lib/time";
import type { StandingsView, ViewRow } from "@/src/server/seasons/visibility";
import { daysBetween } from "./format";

/** `days` es null cuando el modo de la temporada no deja ver los números de esa persona. */
export type WeekCell = { weekKey: string; state: WeekMark; days: number | null };
/** Un `ViewRow` entero: sirve tal cual como `row` de `StandingRow`. */
export type BoardRow = ViewRow & {
  /** "Nacho" para las frases; una cuenta eliminada va entera. */
  shortName: string;
  /** Todas las semanas de la temporada, también las que faltan. */
  weeks: WeekCell[];
};
/** `above`: en `chase`, quien tenés inmediatamente arriba. */
export type Board = Pick<StandingsView, "mode" | "revealed"> & { above: { userId: string; gap: number } | null; me: BoardRow | null; rows: BoardRow[]; inactive: BoardRow[] };

/** `weeksMet` trae una entrada por semana empezada; `weekKeys`, todas las de la temporada. */
export function weekCells(weekKeys: string[], weeksMet: boolean[], closed: boolean, days: Map<string, number> | null): WeekCell[] {
  const marks = weekMarks({ weeksMet, totalWeeks: weekKeys.length, closed });
  return weekKeys.map((weekKey, i) => ({ weekKey, state: marks[i], days: days ? (days.get(weekKey) ?? 0) : null }));
}

/** Null con la temporada sellada: terminó y quien mira todavía no puede ver nada. */
export function buildBoard(input: {
  view: StandingsView;
  weekKeys: string[];
  /** La temporada terminó, se haya cerrado o no: ya no hay semana en curso. */
  closed: boolean;
  /** userId → semana → días que sumaron. */
  days: Map<string, Map<string, number>>;
}): Board | null {
  const { view, weekKeys, closed } = input;
  if (view.sealed) return null;
  const toRow = (r: ViewRow): BoardRow => ({
    ...r,
    shortName: r.hasProfile ? r.who.name.split(" ")[0] : r.who.name,
    // Los días de cada semana se ven cuando se ven los demás números de esa persona.
    weeks: weekCells(weekKeys, r.weeksMet, closed, r.stats ? (input.days.get(r.userId) ?? new Map()) : null),
  });
  const above = view.above ? { userId: view.above.row.userId, gap: view.above.gap } : null;
  return { mode: view.mode, revealed: view.revealed, above, me: view.me ? toRow(view.me) : null, rows: view.rows.map(toRow), inactive: view.inactive.map(toRow) };
}

/** Qué filas van en el módulo del grupo: podio (solo con puestos y puntos a la vista), las dos siguientes y la tuya si quedó afuera. */
export function moduleRows(board: Board): { podium: BoardRow[]; rest: BoardRow[]; mine: BoardRow | null } {
  const ranked = board.rows.every((r) => r.rank !== null && r.points !== null);
  const podium = ranked ? board.rows.slice(0, 3) : [];
  const rest = board.rows.slice(podium.length, 5);
  const shown = [...podium, ...rest].some((r) => r.who.you);
  return { podium, rest, mine: shown ? null : (board.rows.find((r) => r.who.you) ?? null) };
}

export type PhrasePart = { text: string; strong?: boolean };

/** "Estás a 110 de Nacho. Maca, a 28 tuyos." Vacía si no competís, si estás solo o si el modo tapa los puntos. */
export function distancePhrase(rows: BoardRow[]): PhrasePart[] {
  const i = rows.findIndex((r) => r.who.you);
  const me = rows[i];
  if (!me || me.points === null || me.rank === null || rows.some((r) => r.points === null || r.rank === null)) return [];
  const tied = rows.find((r) => r !== me && r.rank === me.rank);
  if (tied) return [{ text: `Compartís el puesto con ${tied.shortName}.` }];
  const above = rows[i - 1];
  const below = rows[i + 1];
  const out: PhrasePart[] = [];
  if (above) {
    const gap = above.points! - me.points;
    if (gap > 0) out.push({ text: "Estás a " }, { text: String(gap), strong: true }, { text: ` de ${above.shortName}.` });
    else out.push({ text: `Tenés los mismos puntos que ${above.shortName}, que va arriba por el desempate.` });
  } else if (below) out.push({ text: "Vas primero." });
  if (below) {
    const gap = me.points - below.points!;
    if (gap > 0) out.push({ text: ` ${below.shortName}, a ` }, { text: String(gap), strong: true }, { text: " tuyos." });
    else out.push({ text: ` ${below.shortName} tiene los mismos puntos.` });
  }
  return out;
}

export type Metric = "points" | "days" | "weeks" | "streak" | "minutes";
export const METRICS: { id: Metric; label: string }[] = [
  { id: "points", label: "Puntos" },
  { id: "days", label: "Días" },
  { id: "weeks", label: "Semanas" },
  { id: "streak", label: "Racha" },
  { id: "minutes", label: "Minutos" },
];

export function metricValue(row: BoardRow, metric: Metric): number | null {
  if (metric === "points") return row.points;
  if (metric === "days") return row.totalDays;
  if (!row.stats) return null;
  return { weeks: row.stats.weeksGoalMet, streak: row.stats.bestStreak, minutes: row.stats.minutes }[metric];
}

export function metricUnit(metric: Metric, n: number): string {
  if (metric === "days") return n === 1 ? "día" : "días";
  if (metric === "weeks") return n === 1 ? "semana" : "semanas";
  if (metric === "streak") return "de mejor racha";
  if (metric === "minutes") return "min";
  return n === 1 ? "punto" : "puntos";
}

/**
 * Tabla final según el dato elegido. Por puntos, del cuarto en adelante (los tres primeros están en el podio);
 * por otro dato van todos y los empatados comparten puesto.
 */
export function rowsBy(rows: BoardRow[], metric: Metric): { row: BoardRow; rank: number | null; value: number | null }[] {
  if (metric === "points") return rows.slice(3).map((row) => ({ row, rank: row.rank, value: row.points }));
  const list = rows.map((row, i) => ({ row, i, value: metricValue(row, metric) }));
  list.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.i - b.i);
  return list.map(({ row, value }) => ({ row, value, rank: value === null ? null : 1 + list.filter((x) => (x.value ?? -1) > value).length }));
}

export const ordinal = (n: number) => `${n}.º`;

/** "Semana 4 de 6" */
export function seasonWeek(today: string, start: string, end: string): string {
  const keys = weekKeysBetween(start, end);
  const n = keys.filter((k) => k <= today).length;
  return `Semana ${Math.max(n, 1)} de ${keys.length}`;
}

/** El número grande de la cabecera y lo que dice debajo. `masked`: los puntos están tapados hasta la entrega. */
export function countdown(today: string, end: string, masked = false): { value: string | null; label: string } {
  const n = daysBetween(today, end);
  if (n <= 0) return { value: null, label: "Último día" };
  return { value: String(n), label: `${n === 1 ? "día" : "días"} para ${masked ? "la coronación" : "el cierre"}` };
}

export function averagePoints(rows: BoardRow[]): number | null {
  const points = rows.flatMap((r) => (r.points === null ? [] : [r.points]));
  return points.length && points.length === rows.length ? Math.round(points.reduce((a, b) => a + b, 0) / points.length) : null;
}

export function averagePhrase(points: number, average: number): string {
  const diff = points - average;
  if (diff === 0) return `Justo en el promedio del grupo (${average}).`;
  return `${plural(Math.abs(diff), "punto", "puntos")} ${diff > 0 ? "más" : "menos"} que el promedio del grupo (${average}).`;
}
