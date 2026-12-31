/** Formatos y etiquetas del editor de series (puros, es-AR). */
import type { DropStep } from "@/src/lib/sets";
import { addDays, localDateOf, localTimeOf } from "@/src/lib/time";
import { DEFAULT_REST } from "./rest-timer";
import type { SetKind, WorkoutMode } from "./state";

export type PreviousSetLike = DropStep & { drops?: DropStep[] };

export const KIND_ORDER: SetKind[] = ["normal", "warmup", "approach", "drop", "failure"];
export const KIND_LETTER: Record<Exclude<SetKind, "normal">, string> = { warmup: "W", approach: "A", drop: "D", failure: "F" };
export const KIND_LABEL: Record<SetKind, string> = { normal: "Normal", warmup: "Calentamiento", approach: "Aproximación", drop: "Drop set", failure: "Al fallo" };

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

/** Sin decimales y con punto de miles: "1.000". */
export const formatCount = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(n));

/** "1.234 kg" */
export function formatVolume(kg: number): string {
  return `${formatCount(kg)} kg`;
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

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
/** "hoy, 8:10", "ayer, 19:40", "miércoles, 18:30" si fue en los últimos seis días; si no, "21 dic, 18:30". */
export function whenText(instant: Date, tz: string, now: Date): string {
  const today = localDateOf(now, tz);
  const date = localDateOf(instant, tz);
  const day =
    date === today ? "hoy"
    : date === addDays(today, -1) ? "ayer"
    : date < today && date > addDays(today, -7) ? WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
    : shortDate(date, today);
  return `${day}, ${localTimeOf(instant, tz).replace(/^0/, "")}`;
}

/** "hoy", "ayer", "hace 3 días" y, pasado un mes, la fecha. Recibe fechas locales. */
export function agoText(localDate: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${localDate}T12:00:00Z`)) / 86_400_000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  return days <= 30 ? `hace ${days} días` : shortDate(localDate, today);
}

/** Hoy en la zona del dispositivo, "YYYY-MM-DD". Solo en el cliente. */
export const todayLocalDate = () => localDateOf(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Qué es cada tipo de serie, para la hoja donde se elige. */
export const KIND_HINT: Record<SetKind, string> = {
  normal: "La serie de trabajo.",
  warmup: "Liviana, para entrar en calor.",
  approach: "Te acercás al peso de trabajo.",
  drop: "Bajás el peso y seguís sin descansar.",
  failure: "Hasta que no sale otra repetición.",
};

const fullStep = (s: DropStep) => {
  const amount = s.reps !== null ? String(s.reps) : s.durationSeconds !== null ? formatSeconds(s.durationSeconds) : null;
  const kg = s.weightKg !== null && s.weightKg > 0 ? `${formatKg(s.weightKg)} kg` : null;
  if (kg) return amount === null ? kg : `${kg} × ${amount}`;
  return amount === null ? "—" : s.reps !== null ? `${amount} reps` : amount;
};

/** La serie que viene, en un renglón: "60 × 10", "10 reps", "45 s". Lo que no está cargado sale de la vez pasada, como en su fila. */
export function upNextText(set: DropStep, previous?: DropStep): string {
  const s = { weightKg: set.weightKg ?? previous?.weightKg ?? null, reps: set.reps ?? previous?.reps ?? null, durationSeconds: set.durationSeconds ?? previous?.durationSeconds ?? null };
  if (s.weightKg && s.reps !== null) return `${formatKg(s.weightKg)} × ${s.reps}`;
  const text = fullStep(s);
  return text === "—" ? "" : text;
}

/** "62,5 kg × 8", "10 reps", "45 s"; un dropset une sus bajadas con flechas. */
export const setFullText = (s: PreviousSetLike) => [s, ...(s.drops ?? [])].map(fullStep).join(" → ");
