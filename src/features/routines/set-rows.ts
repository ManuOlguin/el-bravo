/** Las series de un ejercicio de la rutina, listas para leer: una fila por serie (puro, es-AR). */
import { formatKg, formatSeconds, KIND_LABEL, setLabels } from "@/src/features/workout/format";
import { formatClock, restFor } from "@/src/features/workout/rest-timer";
import { altRows } from "@/src/features/workout/set-row-style";
import type { SetKind } from "@/src/features/workout/state";
import type { DropStep } from "@/src/lib/sets";
import { sharedRest } from "./editor";

export type TableSet = {
  id?: string | null;
  kind: SetKind;
  targetReps: number | null;
  targetDurationSeconds: number | null;
  targetWeightKg: number | null;
  restSeconds: number | null;
  targetDrops?: DropStep[];
};
export type TableExercise = { restSeconds: number | null; exercise: { measureType: "reps" | "duration" }; sets: TableSet[] };

/** `null`: sin definir. */
type Step = { kilos: string | null; amount: string | null };
export type SetRow = Step & {
  id: string | null;
  kind: SetKind;
  /** Lo que se ve, como en vivo: "W", "1", "D". */
  label: string;
  /** "Calentamiento", "Serie 1", "Drop set": donde la letra sola no alcanza. */
  name: string;
  /** El otro fondo de las normales (`altRows`). */
  alt: boolean;
  /** Para nombrarla en una frase: "de la serie 1", "del calentamiento". */
  spoken: string;
  /** Solo si el descanso varía por serie. */
  rest: string | null;
  drops: Step[];
};
export type SetTable = { amountLabel: "Reps" | "Tiempo"; hasRest: boolean; rows: SetRow[] };

const SPOKEN: Record<Exclude<SetKind, "normal">, string> = {
  warmup: "del calentamiento",
  approach: "de la aproximación",
  drop: "del drop set",
  failure: "de la serie al fallo",
};

const stepsOf = (s: TableSet): DropStep[] => [{ reps: s.targetReps, durationSeconds: s.targetDurationSeconds, weightKg: s.targetWeightKg }, ...(s.targetDrops ?? [])];

export function setTable(e: TableExercise): SetTable {
  const steps = e.sets.flatMap(stepsOf);
  const timed = steps.some((s) => s.reps === null && s.durationSeconds !== null);
  // Con reps en alguna, la columna es de reps y el tiempo se entiende por su unidad.
  const byTime = !steps.some((s) => s.reps !== null) && (timed || e.exercise.measureType === "duration");

  const step = (s: DropStep): Step => {
    const time = s.durationSeconds === null ? null : formatSeconds(s.durationSeconds);
    return {
      kilos: s.weightKg ? formatKg(s.weightKg) : null,
      amount: s.reps !== null ? String(s.reps) : byTime && time ? time.replace(/(:\d\d) min$/, "$1") : time,
    };
  };
  const spoken = (kind: SetKind, label: string, i: number) => {
    if (kind === "normal") return `de la serie ${label}`;
    const same = e.sets.flatMap((s, j) => (s.kind === kind ? [j] : []));
    return same.length > 1 ? `${SPOKEN[kind]} ${same.indexOf(i) + 1}` : SPOKEN[kind];
  };

  const labels = setLabels(e.sets);
  const hasRest = sharedRest(e) === "varies";
  const alt = altRows(e.sets);
  const rows = e.sets.map((s, i): SetRow => {
    const [main, ...drops] = stepsOf(s).map(step);
    const rest = restFor(s, e);
    return {
      ...main,
      id: s.id ?? null,
      kind: s.kind,
      label: labels[i],
      name: s.kind === "normal" ? `Serie ${labels[i]}` : KIND_LABEL[s.kind],
      alt: alt[i],
      spoken: spoken(s.kind, labels[i], i),
      rest: !hasRest ? null : rest === 0 ? "Sin" : formatClock(rest),
      drops,
    };
  });
  return { amountLabel: byTime ? "Tiempo" : "Reps", hasRest, rows };
}
