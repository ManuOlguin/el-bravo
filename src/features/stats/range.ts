import type { StatsRange } from "@/src/server/stats";

/** Aparte de `RangePicker`: una página de servidor no puede leer constantes de un archivo "use client". */
export const RANGE_LABEL: Record<StatsRange, string> = { "4w": "4 semanas", "12w": "12 semanas", all: "Todo" };
export const RANGE_PHRASE: Record<StatsRange, string> = { "4w": "en 4 semanas", "12w": "en 12 semanas", all: "desde que empezaste" };

/** Con qué período abre Stats. */
export const DEFAULT_RANGE: StatsRange = "12w";

/** El período de `?range=`. Si falta o no existe, el de siempre. */
export function statsRange(raw: unknown): StatsRange {
  return typeof raw === "string" && Object.hasOwn(RANGE_LABEL, raw) ? (raw as StatsRange) : DEFAULT_RANGE;
}
