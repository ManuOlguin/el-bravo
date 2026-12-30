import { formatDuration } from "@/src/lib/time";
import { SEASON_AWARD_INFO, type SeasonAwardType } from "@/src/server/scoring/awards";

const KG = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** Las que no pierden solo la "s". */
const SINGULAR: Record<string, string> = { reacciones: "reacción", sesiones: "sesión", lunes: "lunes" };

/** "14 días", "1 h 20 min", "12.400 kg" */
export function formatAwardValue(type: SeasonAwardType, value: number): string {
  const info = SEASON_AWARD_INFO[type];
  if (info.format === "kg") return `${KG.format(value)} kg`;
  if (info.format === "minutes") return formatDuration(value);
  const n = Math.round(value * 10) / 10;
  return `${String(n).replace(".", ",")} ${n === 1 ? (SINGULAR[info.unit] ?? info.unit.replace(/s$/, "")) : info.unit}`;
}
