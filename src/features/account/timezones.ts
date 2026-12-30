// Lista corta del selector de zona horaria (el resto va en "Otra").
export const COMMON_TIMEZONES: { value: string; label: string }[] = [
  { value: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
  { value: "America/Montevideo", label: "Uruguay (Montevideo)" },
  { value: "America/Santiago", label: "Chile (Santiago)" },
  { value: "Europe/Madrid", label: "España (Madrid)" },
  { value: "America/Mexico_City", label: "México (Ciudad de México)" },
  { value: "UTC", label: "UTC" },
];

/** Todas las zonas IANA que conoce el runtime, sin las de la lista corta. */
export function otherTimezones(): string[] {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const common = new Set(COMMON_TIMEZONES.map((t) => t.value));
  // ICU lista "America/Buenos_Aires" (canónica): ya está cubierta por la opción de Argentina.
  common.add("America/Buenos_Aires");
  return all.filter((tz) => !common.has(tz));
}

/** "Buenos Aires", "Ciudad de México", "Lima". */
export function zoneCity(tz: string): string {
  const label = COMMON_TIMEZONES.find((t) => t.value === tz)?.label;
  if (label) return /\((.+)\)/.exec(label)?.[1] ?? label;
  return (tz.split("/").pop() ?? tz).replaceAll("_", " ");
}

/** "GMT-3" en la fecha dada. */
export function zoneOffset(tz: string, at: Date): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value;
  return !part || part === "GMT" || part === "UTC" ? "GMT+0" : part;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Por ciudad, sin acentos. Sin texto no devuelve nada: la lista entera son cientos. */
export function searchZones(zones: string[], query: string, limit = 20): string[] {
  const q = plain(query.trim());
  return q ? zones.filter((z) => plain(zoneCity(z)).includes(q)).slice(0, limit) : [];
}

/** De dónde salió la zona, para poner después de la ciudad. `null` en las cuentas que ya existían: no se sabe. */
export function zoneOrigin(source: string | null, changed: boolean): string | null {
  if (changed || source === "manual") return "la elegiste vos";
  return source === "device" ? "la tomamos de tu teléfono al crear la cuenta" : null;
}
