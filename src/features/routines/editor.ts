/** Reglas del editor de rutinas (puras, es-AR). */
import type { RoutineVisibility } from "@/src/schemas/routine";
import { REST_PRESETS, setLabels } from "@/src/features/workout/format";
import { membersAt, supersetNumbers } from "@/src/features/workout/superset";
import { DEFAULT_REST_SECONDS, workoutReducer, type SetKind, type WorkoutAction, type WorkoutDraft } from "@/src/features/workout/state";

export type EditorAction = WorkoutAction | { type: "setRest"; key: string; seconds: number };

/** El reducer de los entrenamientos con las reglas propias del editor de rutinas. */
export function editorReducer(s: WorkoutDraft, a: EditorAction): WorkoutDraft {
  switch (a.type) {
    // El mismo ejercicio: cambiarlo cortaría su historial y sus notas.
    case "replaceExercise":
      return s.exercises.some((e) => e.key === a.key && e.exercise.id === a.exercise.id) ? s : workoutReducer(s, a);
    // El descanso propio de una serie gana al entrenar: si quedara, elegir uno para el ejercicio no cambiaría nada.
    case "setRest":
      // En una superserie el descanso es uno solo.
      if (membersAt(s.exercises, s.exercises.findIndex((e) => e.key === a.key))) return workoutReducer(s, { type: "setSupersetRest", key: a.key, seconds: a.seconds });
      if (s.exercises.some((e) => e.key === a.key && sharedRest(e) === a.seconds)) return s;
      return {
        ...s,
        exercises: s.exercises.map((e) =>
          e.key === a.key ? { ...e, restSeconds: a.seconds, sets: e.sets.map((x) => (x.restSeconds === null ? x : { ...x, restSeconds: null })) } : e
        ),
      };
    default:
      return workoutReducer(s, a);
  }
}

/** Lo que se guarda, sin claves internas: si dos fotos son iguales, no hay cambios que perder. */
export function editorSnapshot(draft: WorkoutDraft, visibility: RoutineVisibility): string {
  const groups = supersetNumbers(draft.exercises);
  return JSON.stringify([
    draft.routineName.trim(),
    draft.notes.trim(),
    visibility,
    draft.exercises.map((e, i) => [
      groups[i] === null ? null : [groups[i], e.superset?.restSeconds],
      e.routineExerciseId ?? null,
      e.exercise.id,
      e.restSeconds,
      e.notes.trim(),
      e.sets.map((s) => [
        s.routineSetId ?? null, s.kind, s.reps, s.durationSeconds, s.weightKg, s.restSeconds,
        s.kind === "drop" ? s.drops.map((d) => [d.reps, d.durationSeconds, d.weightKg]) : [],
      ]),
    ]),
  ]);
}

export function missingToSave(draft: WorkoutDraft): string | null {
  const missing = [!draft.routineName.trim() && "un nombre", draft.exercises.length === 0 && "al menos un ejercicio"].filter(Boolean);
  return missing.length ? missing.join(" y ") : null;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Los de producción más el que ya tiene el ejercicio, para que siempre haya uno elegido. */
export function restOptions(current: number | null): { seconds: number; label: string }[] {
  const all = new Set<number>(REST_PRESETS);
  if (current !== null) all.add(current);
  return [...all].sort((a, b) => a - b).map((seconds) => ({ seconds, label: seconds === 0 ? "Sin descanso" : clock(seconds) }));
}

type Rested = { restSeconds: number | null };

/** El descanso que se usa al entrenar en todas las series, o "varies" si no es el mismo. `null`: ninguno definido. */
export function sharedRest(e: Rested & { sets: Rested[] }): number | null | "varies" {
  const used = e.sets.map((s) => s.restSeconds ?? e.restSeconds);
  if (used.length === 0) return e.restSeconds;
  if (new Set(used.map((s) => s ?? DEFAULT_REST_SECONDS)).size > 1) return "varies";
  return used.find((s) => s !== null) ?? null;
}

/** Sin definir, al entrenar se usa el de por defecto: se muestra ese. */
export function restHeader(seconds: number | null | "varies"): string {
  if (seconds === "varies") return "Descanso: varía por serie";
  return seconds === 0 ? "Sin descanso" : `Descanso ${clock(seconds ?? DEFAULT_REST_SECONDS)}`;
}

export const KIND_OPTIONS: { kind: SetKind; label: string; detail: string }[] = [
  { kind: "normal", label: "Normal", detail: "La serie de trabajo." },
  { kind: "warmup", label: "Calentamiento (W)", detail: "Liviana, para entrar en calor." },
  { kind: "approach", label: "Aproximación (A)", detail: "Subís de a poco hasta el peso de trabajo." },
  { kind: "drop", label: "Drop set (D)", detail: "Bajás el peso y seguís sin descansar." },
  { kind: "failure", label: "Al fallo (F)", detail: "Hasta que no sale una más." },
];

/** El primer error de validación, con el ejercicio y la serie: `exercises.0.sets.1.targetReps` → "Press de Banca, serie 2: …". */
export function invalidText(fieldErrors: Record<string, string[]> | undefined, draft: WorkoutDraft): string | null {
  const [first] = Object.entries(fieldErrors ?? {});
  if (!first) return null;
  const [path, [message]] = first;
  const [, exercise, set] = /^exercises\.(\d+)(?:\.sets\.(\d+))?/.exec(path) ?? [];
  const e = exercise === undefined ? undefined : draft.exercises[Number(exercise)];
  if (!e) return message;
  const label = set === undefined ? undefined : setLabels(e.sets)[Number(set)];
  return `${e.exercise.name}${label ? `, serie ${label}` : ""}: ${message}`;
}
