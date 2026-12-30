import { addDays, type LocalDate } from "@/src/lib/time";
import type { DateRange, StatsRange } from "@/src/server/stats";
import { shortDate } from "./weeks";

/** Aparte de `RangePicker`: una página de servidor no puede leer constantes de un archivo "use client". */
type Preset = Extract<StatsRange, string>;
const LABEL: Record<Exclude<Preset, "this-year">, string> = { "4w": "4 semanas", "12w": "12 semanas", all: "Todo" };
const PHRASE: Record<Exclude<Preset, "this-year">, string> = { "4w": "en 4 semanas", "12w": "en 12 semanas", all: "desde que empezaste" };
const isPreset = (v: string): v is Preset => v === "this-year" || Object.hasOwn(LABEL, v);

/** Con qué período abre Stats. */
export const DEFAULT_RANGE: StatsRange = "12w";

const yearOf = (d: LocalDate) => d.slice(0, 4);
/** Que exista en el calendario (no 30 de febrero) y que no sea un año escrito a medias ("0020"). */
const isDate = (v: string) => /^(19|2\d)\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;

/** El período de `?range=`: uno fijo, o "AAAA-MM-DD..AAAA-MM-DD". Si falta o no existe, el de siempre. `today`: la fecha de la persona. */
export function statsRange(raw: unknown, today: LocalDate): StatsRange {
  if (typeof raw !== "string") return DEFAULT_RANGE;
  if (isPreset(raw)) return raw;
  const [from, to, ...rest] = raw.split("..");
  if (rest.length || !to || !isDate(from) || !isDate(to) || to < from || from > today) return DEFAULT_RANGE;
  return { from, to: to > today ? today : to };
}

export const rangeParam = (range: StatsRange) => (typeof range === "string" ? range : `${range.from}..${range.to}`);

/** Lo que dice la opción. Con otro año va en números, para que entre. */
export function rangeLabel(range: StatsRange, today: LocalDate): string {
  if (range === "this-year") return yearOf(today);
  if (typeof range === "string") return LABEL[range];
  const { from, to } = range;
  const numbers = (d: LocalDate) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}/${d.slice(2, 4)}`;
  const day = yearOf(from) === yearOf(today) && yearOf(to) === yearOf(today) ? shortDate : numbers;
  return from === to ? day(from) : `${day(from)} al ${day(to)}`;
}

/** Para seguir una frase: "12 entrenamientos en 2027", "del 3 mar al 5 abr". */
export function rangePhrase(range: StatsRange, today: LocalDate): string {
  if (range === "this-year") return `en ${yearOf(today)}`;
  if (typeof range === "string") return PHRASE[range];
  const { from, to } = range;
  const thisYear = yearOf(from) === yearOf(today) && yearOf(to) === yearOf(today);
  const day = (d: LocalDate) => (thisYear ? shortDate(d) : `${shortDate(d)} ${yearOf(d)}`);
  return from === to ? `el ${day(from)}` : `del ${day(from)} al ${day(to)}`;
}

/** Las dos fechas elegidas a mano: el período, o qué tiene mal cada una. */
export function pickRange(from: string, to: string, today: LocalDate): { range: DateRange; errors?: undefined } | { range?: undefined; errors: { from?: string; to?: string } } {
  const check = (v: string) => (!isDate(v) ? "Elegí una fecha." : v > today ? "Ese día todavía no llegó." : undefined);
  const errors: { from?: string; to?: string } = {};
  const [badFrom, badTo] = [check(from), check(to)];
  if (badFrom) errors.from = badFrom;
  if (badTo) errors.to = badTo;
  else if (!badFrom && to < from) errors.to = "No puede ser antes del inicio.";
  return errors.from || errors.to ? { errors } : { range: { from, to } };
}
