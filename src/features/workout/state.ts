/**
 * Estado del editor de entrenamientos (W2-1 Task 1): un reducer puro compartido por los tres modos.
 * - `plan`: rutina (los valores son objetivos).
 * - `log`: registrar a posteriori (todas las series cuentan como hechas).
 * - `live`: en tiempo real (se tachan series; solo las completadas se guardan).
 * Sin dependencias de React ni del servidor: se testea con Vitest.
 */
import { setVolumeKg, type DropStep } from "@/src/lib/sets";
import { localDateOf, localTimeOf } from "@/src/lib/time";
import type { ExerciseSummary } from "@/src/features/exercises/types";
import { activityInputSchema, type ActivityInput } from "@/src/schemas/workout";
import { routineInputSchema, type RoutineForEditor, type RoutineInput } from "@/src/schemas/routine";
import type { z } from "zod";
import { joinNext, normalizeSupersets, ownRest, setSupersetRest, splitAfter, supersetNumbers, type Superset } from "./superset";
import { addPause, cleanPauses, closePause, mergePauses, openPause, pausedMs, pausesOf, samePauses, type Pause } from "./pause";

export type SetKind = "warmup" | "approach" | "normal" | "drop" | "failure";

export type SetDraft = {
  key: string;
  kind: SetKind;
  reps: number | null;
  durationSeconds: number | null;
  weightKg: number | null;
  /** Bajadas de un dropset, después del primer peso. Se guardan solo si `kind` es "drop". */
  drops: DropStep[];
  restSeconds: number | null;
  completed: boolean;
  completedAt: number | null;
  /** Serie de la rutina a la que corresponde (de ahí sale su historial); `null` si se agregó en el momento. */
  routineSetId: string | null;
};

export type ExerciseDraft = {
  key: string;
  exercise: ExerciseSummary;
  /** En `plan`, la nota general del ejercicio en la rutina; en `live` y `log`, la nota de ese día. */
  notes: string;
  /** Nota general de la rutina, solo para mostrarla al entrenar. */
  baseNotes: string | null;
  /** Ejercicio de la rutina al que corresponde; `null` si se agregó o se reemplazó. */
  routineExerciseId: string | null;
  restSeconds: number | null;
  /** La superserie de la que es parte (`superset.ts`). Falta en los borradores guardados antes de que existieran. */
  superset?: Superset | null;
  sets: SetDraft[];
};

export type WorkoutMode = "plan" | "log" | "live";

export type WorkoutDraft = {
  clientRequestId: string;
  mode: WorkoutMode;
  routineId: string | null;
  routineName: string;
  activityCategoryId: string | null;
  /** Qué hiciste, si elegiste "Otra". */
  customCategoryName: string;
  localDate: string;
  localTime: string;
  durationMinutes: number | null;
  notes: string;
  /** Lo que ven los amigos. En vivo se escribe después, en el resumen. */
  publicNote: string;
  startedAtMs: number | null;
  /** Pausas del entrenamiento en vivo. Falta en los borradores guardados antes de que existieran. */
  pauses?: Pause[];
  exercises: ExerciseDraft[];
  /** Se cargó una rutina cuando ya había ejercicios. */
  mixed?: boolean;
};

type FieldValues = {
  activityCategoryId: string | null;
  /** Qué hiciste, si elegiste "Otra". */
  customCategoryName: string;
  localDate: string;
  localTime: string;
  durationMinutes: number | null;
  notes: string;
  publicNote: string;
  routineName: string;
};

export type WorkoutAction =
  | { type: "addExercises"; exercises: ExerciseSummary[]; defaultRest?: number }
  | { type: "removeExercise"; key: string }
  | { type: "moveExercise"; key: string; dir: -1 | 1 }
  | { type: "replaceExercise"; key: string; exercise: ExerciseSummary }
  | { type: "updateExercise"; key: string; patch: Partial<Pick<ExerciseDraft, "notes" | "restSeconds">> }
  | { type: "addSet"; exerciseKey: string }
  | { type: "removeSet"; exerciseKey: string; setKey: string }
  /** "Deshacer" una quita. `before`: las claves de los que tenía adelante, para volver a su lugar aunque la lista haya cambiado. */
  | { type: "restoreExercise"; exercise: ExerciseDraft; before: string[]; /** Con quiénes estaba en superserie. */ mates?: string[] }
  | { type: "restoreSet"; exerciseKey: string; set: SetDraft; before: string[] }
  | { type: "updateSet"; exerciseKey: string; setKey: string; patch: Partial<Omit<SetDraft, "key">> }
  | { type: "toggleSetDone"; exerciseKey: string; setKey: string; nowMs: number }
  | { [F in keyof FieldValues]: { type: "setField"; field: F; value: FieldValues[F] } }[keyof FieldValues]
  /** Une el ejercicio con el que le sigue. `restSeconds`: el descanso, si no es el que ya tenían. */
  | { type: "joinNext"; key: string; restSeconds?: number }
  /** Lo suelta del que le sigue. `restSeconds`: el de los que quedan unidos abajo. */
  | { type: "splitAfter"; key: string; restSeconds?: number }
  | { type: "setSupersetRest"; key: string; seconds: number }
  /** Al terminar de ordenar: mover va de a un paso, y pasar por el medio de una superserie no la tiene que romper. */
  | { type: "settleSupersets" }
  | { type: "restoreSupersets"; supersets: Record<string, Superset | null> }
  | { type: "loadRoutine"; routine: RoutineForEditor; replace?: boolean }
  /** Suma los ejercicios de la rutina a los que ya hay. */
  | { type: "appendRoutine"; routine: RoutineForEditor }
  | { type: "pause"; nowMs: number }
  | { type: "resume"; nowMs: number }
  /** Lo que pausó o reanudó otra pestaña. */
  | { type: "syncPauses"; pauses: Pause[] }
  /** `minutes`: la duración cargada a mano (vale tal cual); si falta, se cuenta hasta `nowMs` sin las pausas. */
  | { type: "finishLive"; nowMs: number; tz: string; minutes?: number }
  | { type: "replace"; draft: WorkoutDraft };

export const DEFAULT_REST_SECONDS = 90;
export const DEFAULT_DURATION_SET_SECONDS = 60;

// --- ids (inyectables para tests) ---

let genId: () => string = () => globalThis.crypto.randomUUID();

/** Reemplaza el generador de claves/ids (solo tests). */
export function setIdGenerator(fn: () => string) {
  genId = fn;
}

// --- helpers ---

/** Bajada sin completar de un dropset. */
export const blankDrop = (): DropStep => ({ reps: null, durationSeconds: null, weightKg: null });

const emptySet = (exercise: ExerciseSummary, completed: boolean): SetDraft => ({
  key: genId(),
  kind: "normal",
  reps: null,
  durationSeconds: exercise.measureType === "duration" ? DEFAULT_DURATION_SET_SECONDS : null,
  weightKg: null,
  drops: [],
  restSeconds: null,
  completed,
  completedAt: null,
  routineSetId: null,
});

export const isBlank = (s: DropStep) => s.reps === null && s.durationSeconds === null && s.weightKg === null;

/** Serie sin nada cargado (tampoco en sus bajadas, si es un dropset). */
export const isEmptySet = (s: SetDraft) => isBlank(s) && (s.kind !== "drop" || s.drops.every(isBlank));

/** En `log` todas las series cuentan como hechas; en `live` hay que tildarlas. */
const setsStartCompleted = (mode: WorkoutMode) => mode === "log";

/** Repone solo lo quitado, detrás del más cercano de los que tenía adelante. Si ya está, no hace nada. */
function putBack<T extends { key: string }>(list: T[], item: T, before: string[]): T[] {
  if (list.some((x) => x.key === item.key)) return list;
  const at = list.findLastIndex((x) => before.includes(x.key)) + 1;
  return [...list.slice(0, at), item, ...list.slice(at)];
}

function mapExercise(s: WorkoutDraft, key: string, fn: (e: ExerciseDraft) => ExerciseDraft): WorkoutDraft {
  let changed = false;
  const exercises = s.exercises.map((e) => {
    if (e.key !== key) return e;
    changed = true;
    return fn(e);
  });
  return changed ? { ...s, exercises } : s;
}

function mapSet(s: WorkoutDraft, exerciseKey: string, setKey: string, fn: (set: SetDraft, i: number, all: SetDraft[]) => SetDraft) {
  return mapExercise(s, exerciseKey, (e) => ({ ...e, sets: e.sets.map((set, i, all) => (set.key === setKey ? fn(set, i, all) : set)) }));
}

const mapList = (s: WorkoutDraft, exercises: ExerciseDraft[]): WorkoutDraft => (exercises === s.exercises ? s : { ...s, exercises });

/** Los ejercicios de una rutina, con sus superseries numeradas después de las que ya hay. */
function exercisesFromRoutine(s: WorkoutDraft, routine: RoutineForEditor, after: ExerciseDraft[]): ExerciseDraft[] {
  const last = Math.max(0, ...after.map((e) => e.superset?.group ?? 0));
  const numbers = supersetNumbers(routine.exercises);
  return routine.exercises.map((r, i) => {
    const n = numbers[i];
    return { ...exerciseFromRoutine(r, s.mode), superset: n !== null && r.superset ? { group: last + n, restSeconds: r.superset.restSeconds } : null };
  });
}

function exerciseFromRoutine(r: RoutineForEditor["exercises"][number], mode: WorkoutMode): ExerciseDraft {
  return {
    key: genId(),
    exercise: r.exercise,
    notes: mode === "plan" ? (r.notes ?? "") : "",
    baseNotes: mode === "plan" ? null : r.notes,
    routineExerciseId: r.id ?? null,
    restSeconds: r.restSeconds,
    sets: r.sets.map((t) => ({
      key: genId(),
      kind: t.kind,
      reps: t.targetReps,
      durationSeconds: t.targetDurationSeconds,
      weightKg: r.exercise.tracksWeight ? t.targetWeightKg : null,
      drops: (t.targetDrops ?? []).map((d) => ({ ...d, weightKg: r.exercise.tracksWeight ? d.weightKg : null })),
      restSeconds: t.restSeconds,
      completed: setsStartCompleted(mode),
      completedAt: null,
      routineSetId: t.id ?? null,
    })),
  };
}

// --- reducer ---

export function workoutReducer(s: WorkoutDraft, a: WorkoutAction): WorkoutDraft {
  switch (a.type) {
    case "addExercises": {
      const added = a.exercises.map<ExerciseDraft>((exercise) => ({
        key: genId(),
        exercise,
        notes: "",
        baseNotes: null,
        routineExerciseId: null,
        restSeconds: a.defaultRest ?? DEFAULT_REST_SECONDS,
        sets: Array.from({ length: exercise.measureType === "duration" ? 1 : 3 }, () => emptySet(exercise, setsStartCompleted(s.mode))),
      }));
      return added.length ? { ...s, exercises: [...s.exercises, ...added] } : s;
    }
    case "removeExercise":
      return { ...s, exercises: normalizeSupersets(s.exercises.filter((e) => e.key !== a.key)) };
    case "moveExercise": {
      const i = s.exercises.findIndex((e) => e.key === a.key);
      const j = i + a.dir;
      if (i < 0 || j < 0 || j >= s.exercises.length) return s;
      const exercises = [...s.exercises];
      [exercises[i], exercises[j]] = [exercises[j], exercises[i]];
      return { ...s, exercises };
    }
    case "replaceExercise":
      return mapExercise(s, a.key, (e) => {
        const toDuration = a.exercise.measureType === "duration" && e.exercise.measureType !== "duration";
        return {
          ...e,
          exercise: a.exercise,
          // Es otro ejercicio: empieza sin historial ni nota general.
          baseNotes: null,
          routineExerciseId: null,
          sets: e.sets.map((set) => ({
            ...set,
            routineSetId: null,
            weightKg: a.exercise.tracksWeight ? set.weightKg : null,
            drops: a.exercise.tracksWeight ? set.drops : set.drops.map((d) => ({ ...d, weightKg: null })),
            durationSeconds: toDuration && set.durationSeconds === null ? DEFAULT_DURATION_SET_SECONDS : set.durationSeconds,
          })),
        };
      });
    case "updateExercise":
      return mapExercise(s, a.key, (e) => ({ ...e, ...a.patch }));
    case "addSet":
      return mapExercise(s, a.exerciseKey, (e) => {
        const last = e.sets.at(-1);
        const next: SetDraft = last
          ? { ...last, key: genId(), completed: setsStartCompleted(s.mode), completedAt: null, routineSetId: null }
          : emptySet(e.exercise, setsStartCompleted(s.mode));
        return { ...e, sets: [...e.sets, next] };
      });
    case "removeSet":
      return mapExercise(s, a.exerciseKey, (e) => ({ ...e, sets: e.sets.filter((set) => set.key !== a.setKey) }));
    case "restoreExercise": {
      // Los que se habían quedado sin superserie vuelven a la suya, salvo que ya estén en otra.
      const { superset } = a.exercise;
      const back = s.exercises.map((e) => (superset && a.mates?.includes(e.key) && !e.superset ? { ...e, superset } : e));
      return { ...s, exercises: normalizeSupersets(putBack(back, a.exercise, a.before)) };
    }
    case "restoreSet":
      return mapExercise(s, a.exerciseKey, (e) => ({ ...e, sets: putBack(e.sets, a.set, a.before) }));
    case "updateSet":
      return mapSet(s, a.exerciseKey, a.setKey, (set) => {
        const next = { ...set, ...a.patch };
        // Al pasar a drop aparece una bajada para completar.
        return a.patch.kind === "drop" && next.drops.length === 0 ? { ...next, drops: [blankDrop()] } : next;
      });
    case "toggleSetDone": {
      const wasDone = s.exercises.find((e) => e.key === a.exerciseKey)?.sets.find((x) => x.key === a.setKey)?.completed;
      const next = mapSet(s, a.exerciseKey, a.setKey, (set, i, all) => {
        if (set.completed) return { ...set, completed: false, completedAt: null };
        // Serie vacía: toma los valores de la anterior (los "objetivos" que el usuario ve arriba).
        const prev = i > 0 ? all[i - 1] : null;
        const values = isBlank(set) && prev ? { reps: prev.reps, durationSeconds: prev.durationSeconds, weightKg: prev.weightKg } : {};
        const drops = isEmptySet(set) && set.kind === "drop" && prev?.kind === "drop" ? { drops: prev.drops } : {};
        return { ...set, ...values, ...drops, completed: true, completedAt: a.nowMs };
      });
      // Tildar una serie es volver a entrenar: la pausa termina ahí. Destildar es corregir y no la toca.
      const pauses = pausesOf(s);
      return wasDone === false && openPause(pauses) ? { ...next, pauses: closePause(pauses, a.nowMs) } : next;
    }
    case "setField":
      return { ...s, [a.field]: a.value };
    case "joinNext":
      return mapList(s, joinNext(s.exercises, s.exercises.findIndex((e) => e.key === a.key), a.restSeconds));
    case "splitAfter":
      return mapList(s, splitAfter(s.exercises, s.exercises.findIndex((e) => e.key === a.key), a.restSeconds));
    case "setSupersetRest":
      return mapList(s, setSupersetRest(s.exercises, s.exercises.findIndex((e) => e.key === a.key), a.seconds));
    case "settleSupersets":
      return mapList(s, normalizeSupersets(s.exercises));
    case "restoreSupersets":
      return mapList(s, normalizeSupersets(s.exercises.map((e) => (e.key in a.supersets ? { ...e, superset: a.supersets[e.key] } : e))));
    case "loadRoutine": {
      if (s.exercises.length > 0 && !a.replace) return s;
      return {
        ...s,
        mixed: false,
        routineId: a.routine.id,
        routineName: a.routine.name,
        exercises: exercisesFromRoutine(s, a.routine, []),
      };
    }
    case "appendRoutine": {
      // Un entrenamiento guarda una sola rutina: si ya había ejercicios cargados, queda la que estaba (o ninguna).
      const first = s.exercises.length === 0;
      return {
        ...s,
        mixed: !first,
        routineId: first ? a.routine.id : s.routineId,
        routineName: first ? a.routine.name : s.routineName,
        exercises: [...s.exercises, ...exercisesFromRoutine(s, a.routine, s.exercises)],
      };
    }
    case "pause": {
      // Solo un entrenamiento en vivo ya empezado.
      if (s.mode !== "live" || s.startedAtMs === null) return s;
      const pauses = pausesOf(s);
      const next = addPause(pauses, a.nowMs);
      return next === pauses ? s : { ...s, pauses: next };
    }
    case "resume": {
      const pauses = pausesOf(s);
      const next = closePause(pauses, a.nowMs);
      return next === pauses ? s : { ...s, pauses: next };
    }
    case "syncPauses": {
      const pauses = pausesOf(s);
      const next = mergePauses(pauses, cleanPauses(a.pauses));
      return samePauses(pauses, next) ? s : { ...s, pauses: next };
    }
    case "finishLive": {
      const start = s.startedAtMs ?? a.nowMs;
      const startDate = new Date(start);
      const exercises = s.exercises
        .map((e) => ({ ...e, sets: e.sets.filter((set) => set.completed) }))
        .filter((e) => e.sets.length > 0);
      // El tiempo en pausa no cuenta. La pausa que sigue abierta se corta en el fin elegido.
      // La duración corregida a mano vale tal cual: puede pasar el reloj (arrancó la app tarde).
      const minutes = a.minutes ?? (a.nowMs - start - pausedMs(pausesOf(s), start, a.nowMs)) / 60_000;
      return {
        ...s,
        durationMinutes: Math.max(1, Math.round(minutes)),
        localDate: localDateOf(startDate, a.tz),
        localTime: localTimeOf(startDate, a.tz),
        exercises,
      };
    }
    case "replace":
      return a.draft;
  }
}

// --- constructores ---

export function newDraft(mode: WorkoutMode, now: { localDate: string; localTime: string; nowMs?: number }): WorkoutDraft {
  return {
    clientRequestId: genId(),
    mode,
    routineId: null,
    routineName: "",
    activityCategoryId: null,
    customCategoryName: "",
    localDate: now.localDate,
    localTime: now.localTime,
    durationMinutes: null,
    notes: "",
    publicNote: "",
    startedAtMs: mode === "live" ? (now.nowMs ?? null) : null,
    exercises: [],
  };
}

/** Rutina → borrador (para editarla en modo `plan` o entrenarla en `live`). */
export function draftFromRoutine(
  routine: RoutineForEditor,
  mode: WorkoutMode,
  now: { localDate: string; localTime: string; nowMs?: number }
): WorkoutDraft {
  return { ...workoutReducer(newDraft(mode, now), { type: "loadRoutine", routine }), notes: mode === "plan" ? (routine.notes ?? "") : "" };
}

/** Entrenamiento guardado (`getActivityForEdit`) → borrador en modo `log`. */
export function draftFromActivity(input: ActivityInput & { id: string }, exercises: Map<string, ExerciseSummary>): WorkoutDraft {
  return {
    clientRequestId: input.clientRequestId,
    mode: "log",
    routineId: input.routineId ?? null,
    routineName: "",
    activityCategoryId: input.activityCategoryId,
    customCategoryName: input.customCategoryName ?? "",
    localDate: input.localDate,
    localTime: input.localTime,
    durationMinutes: input.durationMinutes,
    notes: input.notes ?? "",
    publicNote: input.publicNote ?? "",
    startedAtMs: null,
    exercises: normalizeSupersets(input.exercises.flatMap((e) => {
      const exercise = exercises.get(e.exerciseId);
      if (!exercise) return [];
      const rests = e.sets.map((s) => s.restSeconds);
      const shared = rests.every((r) => r === rests[0]) ? (rests[0] ?? null) : null;
      return [
        {
          key: genId(),
          exercise,
          notes: e.notes ?? "",
          baseNotes: null,
          routineExerciseId: e.routineExerciseId ?? null,
          restSeconds: shared,
          // El entrenamiento no guarda el descanso de la superserie, y al editarlo tampoco se ve.
          superset: e.supersetGroup ? { group: e.supersetGroup, restSeconds: ownRest({ ...e, restSeconds: null }) } : null,
          sets: e.sets.map((s) => ({
            key: genId(),
            kind: s.kind,
            reps: s.reps,
            durationSeconds: s.durationSeconds,
            weightKg: s.weightKg,
            drops: s.drops ?? [],
            restSeconds: shared === null ? s.restSeconds : null,
            completed: true,
            completedAt: null,
            routineSetId: s.routineSetId ?? null,
          })),
        },
      ];
    })),
  };
}

// --- conversiones a inputs del servidor ---

/** Error de validación del borrador, con mensajes en español por campo (`fieldErrors["exercises.0.sets.1.reps"]`). */
export class WorkoutDraftError extends Error {
  constructor(public fieldErrors: Record<string, string[]>) {
    super(Object.values(fieldErrors)[0]?.[0] ?? "Revisá los datos del entrenamiento");
    this.name = "WorkoutDraftError";
  }
}

function zodToFieldErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) (out[issue.path.map(String).join(".") || "_"] ??= []).push(issue.message);
  return out;
}

const restOf = (e: ExerciseDraft, s: SetDraft) => s.restSeconds ?? e.restSeconds;

const weightOf = (e: ExerciseDraft, kg: number | null) => (e.exercise.tracksWeight && kg !== null && Number.isFinite(kg) ? kg : null);

/** Bajadas a guardar, solo de un dropset. Entrenando se descartan las vacías; en la rutina quedan (dicen cuántas bajadas son). */
function dropsOf(e: ExerciseDraft, s: SetDraft, keepBlank: boolean): DropStep[] | undefined {
  if (s.kind !== "drop") return undefined;
  const drops = s.drops.filter((d) => keepBlank || !isBlank(d)).map((d) => ({ ...d, weightKg: weightOf(e, d.weightKg) }));
  return drops.length ? drops : undefined;
}

/** `needsName`: la actividad elegida es "Otra", que pide decir qué hiciste. */
export function toActivityInput(d: WorkoutDraft, { needsName = false }: { needsName?: boolean } = {}): ActivityInput {
  const missing: Record<string, string[]> = {};
  if (!d.activityCategoryId) missing.activityCategoryId = ["Elegí qué hiciste."];
  if (needsName && !d.customCategoryName?.trim()) missing.customCategoryName = ["Escribí qué hiciste."];
  if (d.durationMinutes === null || !Number.isFinite(d.durationMinutes) || d.durationMinutes < 1) {
    missing.durationMinutes = ["Falta la duración."];
  }
  if (Object.keys(missing).length) throw new WorkoutDraftError(missing);

  const exercises = d.exercises
    .map((e) => ({
      supersetGroup: e.superset?.group ?? null,
      exerciseId: e.exercise.id,
      routineExerciseId: e.routineExerciseId,
      notes: e.notes.trim() || null,
      sets: e.sets
        .filter((s) => (d.mode === "live" ? s.completed : true) && !isEmptySet(s))
        .map((s) => ({
          kind: s.kind,
          reps: s.reps,
          durationSeconds: s.durationSeconds,
          weightKg: weightOf(e, s.weightKg),
          drops: dropsOf(e, s, false),
          restSeconds: restOf(e, s),
          completed: true,
          routineSetId: s.routineSetId,
        })),
    }))
    .filter((e) => e.sets.length > 0);
  // Se numeran con lo que se manda: quien quedó sin series ya no está.
  const groups = supersetNumbers(exercises.map((e) => ({ superset: e.supersetGroup === null ? null : { group: e.supersetGroup, restSeconds: 0 } })));

  const parsed = activityInputSchema.safeParse({
    clientRequestId: d.clientRequestId,
    activityCategoryId: d.activityCategoryId,
    // `?.`: un borrador guardado en el teléfono antes de este cambio no trae el campo.
    customCategoryName: d.customCategoryName?.trim() || null,
    localDate: d.localDate,
    localTime: d.localTime,
    durationMinutes: d.durationMinutes,
    // En vivo no se mandan las notas, que se escriben después, en el resumen: `undefined` deja las que haya.
    // `?.`: un borrador guardado antes de este cambio no trae el campo.
    ...(d.mode === "live" ? {} : { notes: d.notes.trim() || null, publicNote: d.publicNote?.trim() || null }),
    routineId: d.routineId,
    exercises: exercises.map((e, i) => ({ ...e, supersetGroup: groups[i] })),
  });
  if (!parsed.success) throw new WorkoutDraftError(zodToFieldErrors(parsed.error));
  return parsed.data;
}

export function toRoutineInput(d: WorkoutDraft): RoutineInput {
  const groups = supersetNumbers(d.exercises);
  const parsed = routineInputSchema.safeParse({
    name: d.routineName,
    notes: d.notes.trim() || null,
    exercises: d.exercises.map((e, i) => ({
      superset: groups[i] === null ? null : { group: groups[i], restSeconds: e.superset!.restSeconds },
      id: e.routineExerciseId,
      exerciseId: e.exercise.id,
      restSeconds: e.restSeconds,
      notes: e.notes.trim() || null,
      sets: e.sets.map((s) => ({
        id: s.routineSetId,
        kind: s.kind,
        targetReps: s.reps,
        targetDurationSeconds: s.durationSeconds,
        targetWeightKg: e.exercise.tracksWeight ? s.weightKg : null,
        targetDrops: dropsOf(e, s, true),
        restSeconds: s.restSeconds,
      })),
    })),
  });
  if (!parsed.success) throw new WorkoutDraftError(zodToFieldErrors(parsed.error));
  return parsed.data;
}

export function draftSummary(d: WorkoutDraft): { exercises: number; setsDone: number; setsTotal: number; volumeKg: number } {
  let setsDone = 0;
  let setsTotal = 0;
  let volumeKg = 0;
  for (const e of d.exercises) {
    for (const s of e.sets) {
      setsTotal++;
      if (!s.completed) continue;
      setsDone++;
      volumeKg += setVolumeKg({ ...s, drops: s.kind === "drop" ? s.drops : [] });
    }
  }
  return { exercises: d.exercises.length, setsDone, setsTotal, volumeKg: Math.round(volumeKg * 10) / 10 };
}

/** Números del resumen post-entreno a partir de lo que se envió (volumen = reps × kg, con las bajadas). */
export function inputSummary(input: ActivityInput): { durationMinutes: number; exercises: number; sets: number; volumeKg: number } {
  let sets = 0;
  let volumeKg = 0;
  for (const e of input.exercises) {
    for (const s of e.sets) {
      sets++;
      volumeKg += setVolumeKg(s);
    }
  }
  return { durationMinutes: input.durationMinutes, exercises: input.exercises.length, sets, volumeKg: Math.round(volumeKg * 10) / 10 };
}

/** Hora de inicio por defecto al registrar: ahora menos la duración, en la zona del usuario. */
export function defaultStart(nowMs: number, durationMinutes: number | null, tz: string): { localDate: string; localTime: string } {
  const start = new Date(nowMs - (durationMinutes ?? 0) * 60_000);
  return { localDate: localDateOf(start, tz), localTime: localTimeOf(start, tz) };
}
