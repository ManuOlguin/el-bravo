/** Formatos y etiquetas del editor de series (puros, es-AR). */
import type { DropStep } from "@/src/lib/sets";
import { localDateOf } from "@/src/lib/time";
import { DEFAULT_REST } from "./rest-timer";
import type { SetKind, WorkoutMode } from "./state";

export type PreviousSetLike = DropStep & { drops?: DropStep[] };

export const KIND_ORDER: SetKind[] = ["normal", "warmup", "approach", "drop", "failure"];
export const KIND_LETTER: Record<Exclude<SetKind, "normal">, string> = { warmup: "W", approach: "A", drop: "D", failure: "F" };
export const KIND_LABEL: Record<SetKind, string> = { normal: "Normal", warmup: "Calentamiento", approach: "Aproximación", drop: "Drop set", failure: "Al fallo" };

export function nextKind(k: SetKind): SetKind {
  return KIND_ORDER[(KIND_ORDER.indexOf(k) + 1) % KIND_ORDER.length];
}

/** Etiqueta de cada serie: W/A/D/F para las especiales y el número para las normales (1, 2, 3…). */
export function setLabels(sets: { kind: SetKind }[]): string[] {
  let n = 0;
  return sets.map((s) => (s.kind === "normal" ? String(++n) : KIND_LETTER[s.kind]));
}

/** "42,5" (coma decimal, sin ceros de más). */
export function formatKg(kg: number): string {
  return (Math.round(kg * 100) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });
}

/** "45 s", "1:30 min". */
export function formatSeconds(s: number): string {
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}:${String(r).padStart(2, "0")} min` : `${m} min`;
}

/** Un peso de la serie: "40×10", "×12", "45 s", "20 kg · 45 s". */
function stepText(s: DropStep): string {
  const kg = s.weightKg !== null && s.weightKg > 0 ? formatKg(s.weightKg) : null;
  if (s.durationSeconds !== null && s.reps === null) return kg ? `${kg} kg · ${formatSeconds(s.durationSeconds)}` : formatSeconds(s.durationSeconds);
  if (s.reps === null) return kg ? `${kg} kg` : "—";
  return kg ? `${kg}×${s.reps}` : `×${s.reps}`;
}

/** Texto compacto de una serie: "40×10"; un dropset encadena sus bajadas: "80×8 → 60×6". */
export function setText(s: PreviousSetLike): string {
  return [s, ...(s.drops ?? [])].map(stepText).join(" → ");
}

/** "1.234 kg" */
export function formatVolume(kg: number): string {
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(kg))} kg`;
}

export const REST_PRESETS = [0, 30, 45, 60, 90, 120, 180, 240] as const;

export function restLabel(s: number | null): string {
  if (s === null) return "Descanso: —";
  if (s === 0) return "Sin descanso";
  return `Descanso: ${formatSeconds(s)}`;
}

/** Descanso de un ejercicio en su encabezado. Sin definir, al entrenar se usa el de por defecto (`restFor`). */
export function restSummary(s: number | null, mode: WorkoutMode): string {
  if (s === 0) return "Sin descanso";
  if (s === null && mode === "log") return "Descanso sin definir";
  // "1:30" ya se entiende sin "min", y en el encabezado del celular no sobra lugar.
  return `Descanso ${formatSeconds(s ?? DEFAULT_REST).replace(/(:\d\d) min$/, "$1")}`;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "8 dic", y con el año si no es el de `today`. Recibe fechas locales "YYYY-MM-DD": sin zonas horarias de por medio. */
export function shortDate(localDate: string, today: string): string {
  const [y, m, d] = localDate.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${y === today.slice(0, 4) ? "" : ` ${y}`}`;
}

/** Hoy en la zona del dispositivo, "YYYY-MM-DD". Solo en el cliente. */
export const todayLocalDate = () => localDateOf(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);

/** El motor dice "Sumó al tiempo del día"; en la UI se lee mejor en segunda persona. */
export function displayReason(reason: string | null): string | null {
  if (!reason) return null;
  if (reason === "Sumó al tiempo del día") return "Se sumó al tiempo de tu día";
  return reason;
}
