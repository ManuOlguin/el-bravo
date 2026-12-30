import { DEFAULT_TZ } from "@/src/lib/time";
import { isValidTimeZone } from "./schemas";

/** Nombres que el navegador o ICU usan para una zona que la app guarda con otro. */
const ALIASES: Record<string, string> = {
  "America/Buenos_Aires": DEFAULT_TZ,
  "Etc/UTC": "UTC",
  "Etc/GMT": "UTC",
  GMT: "UTC",
};

/** Zona lista para guardar, o `null` si no sirve. Nunca lanza. */
export function normalizeTimeZone(tz: unknown): string | null {
  if (typeof tz !== "string") return null;
  const raw = tz.trim();
  if (raw.length > 64 || !isValidTimeZone(raw)) return null; // VarChar(64)
  // `Intl` junta los nombres viejos y nuevos de una misma ciudad: así coincide con la lista del selector.
  const canonical = new Intl.DateTimeFormat("en-US", { timeZone: raw }).resolvedOptions().timeZone;
  return ALIASES[canonical] ?? ALIASES[raw] ?? canonical;
}
