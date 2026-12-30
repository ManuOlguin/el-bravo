/** "¿Estás más fuerte?": de cuánto a cuánto, por ejercicio (kilos o, sin peso, repeticiones) o por actividad sin series (minutos). Puro. */
import { localDateOf, type LocalDate } from "@/src/lib/time";

export type MarkUnit = "kg" | "reps" | "min";
export type MarkSample = { key: string; name: string; unit: MarkUnit; value: number; startedAt: Date };
export type Mark = {
  key: string;
  name: string;
  unit: MarkUnit;
  /** Lo mejor del primer día. */
  from: number;
  /** Lo mejor de todos los días. */
  to: number;
  since: LocalDate;
  /** El día en que lograste `to` por primera vez. */
  date: LocalDate;
  /** Lo mejor de cada día, del más viejo al más nuevo. Los últimos 8. */
  steps: { date: LocalDate; value: number }[];
};

const MAX_STEPS = 8;

export type ExerciseSet = { exerciseId: string; name: string; weightKg: number | null; reps: number | null; startedAt: Date };

/** Un ejercicio con alguna serie con peso se mide en kilos; si nunca llevó peso, en repeticiones. */
export function exerciseSamples(sets: ExerciseSet[]): MarkSample[] {
  const weighted = new Set(sets.filter((s) => (s.weightKg ?? 0) > 0).map((s) => s.exerciseId));
  return sets.flatMap((s): MarkSample[] => {
    const unit = weighted.has(s.exerciseId) ? "kg" : "reps";
    const value = (unit === "kg" ? s.weightKg : s.reps) ?? 0;
    return value > 0 ? [{ key: `exercise:${s.exerciseId}`, name: s.name, unit, value, startedAt: s.startedAt }] : [];
  });
}

/** Primero lo que hiciste en dos días distintos o más, de lo que más subió a lo que menos, en proporción. Después lo de un solo día, lo más nuevo antes. */
export function computeMarks(samples: MarkSample[], tz: string): Mark[] {
  const byKey = new Map<string, { name: string; unit: MarkUnit; days: Map<LocalDate, number> }>();
  for (const s of samples) {
    if (!(s.value > 0)) continue;
    const m = byKey.get(s.key) ?? { name: s.name, unit: s.unit, days: new Map<LocalDate, number>() };
    const date = localDateOf(s.startedAt, tz);
    m.days.set(date, Math.max(m.days.get(date) ?? 0, s.value));
    byKey.set(s.key, m);
  }
  const marks: Mark[] = [];
  for (const [key, m] of byKey) {
    const steps = [...m.days].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
    const to = Math.max(...steps.map((s) => s.value));
    marks.push({
      key,
      name: m.name,
      unit: m.unit,
      from: steps[0].value,
      to,
      since: steps[0].date,
      date: steps.find((s) => s.value === to)!.date,
      steps: steps.slice(-MAX_STEPS),
    });
  }
  return marks.sort((a, b) => Number(isSingle(a)) - Number(isSingle(b)) || (isSingle(a) ? b.date.localeCompare(a.date) : 0) || b.to / b.from - a.to / a.from || b.steps.length - a.steps.length || a.name.localeCompare(b.name));
}

/** De un solo día: hay marca, pero nada con qué compararla. */
export const isSingle = (m: Pick<Mark, "steps">) => m.steps.length === 1;

export const markGain = (m: Pick<Mark, "from" | "to">) => Math.round((m.to - m.from) * 10) / 10;

/** Las que subieron: son las que muestra la pantalla. */
export const improved = (marks: Mark[]) => marks.filter((m) => markGain(m) > 0);

export type MarksTrend = "lifting" | "reps" | "running" | "other" | "same" | "none";

export function marksTrend(marks: Mark[]): MarksTrend {
  if (marks.every(isSingle)) return "none";
  const [best] = improved(marks);
  if (!best) return "same";
  if (best.unit === "kg") return "lifting";
  if (best.unit === "reps") return "reps";
  return best.key === "category:running" ? "running" : "other";
}

export const MARKS_TITLE: Record<Exclude<MarksTrend, "none">, string> = {
  lifting: "Levantás más",
  reps: "Hacés más repeticiones",
  running: "Corrés más",
  other: "Venís mejorando",
  same: "Te mantenés",
};
