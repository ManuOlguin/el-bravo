/**
 * Qué cambió en la rutina con lo que se hizo hoy, y cómo queda si se guarda. Puro.
 * La lista y la rutina nueva salen de la misma pasada: lo que se muestra es exactamente lo que se guarda.
 * Lo que no se hizo no aparece como cambio y queda como estaba.
 */
import type { DropStep } from "@/src/lib/sets";
import type { RoutineForEditor, RoutineInput } from "@/src/schemas/routine";
import type { ActivityInput } from "@/src/schemas/workout";
import { formatKg, formatSeconds, KIND_LABEL, setLabels, setText } from "./format";
import type { SetKind, WorkoutDraft } from "./state";
import { ownRest } from "./superset";

export type DoneExercise = ActivityInput["exercises"][number] & { exerciseName: string };

export type RoutineChange =
  | { kind: "weight" | "reps" | "seconds"; exercise: string; set: string; from: number | null; to: number }
  | { kind: "type"; exercise: string; set: string; from: SetKind; to: SetKind }
  | { kind: "drops"; exercise: string; set: string; to: DropStep[] }
  | { kind: "rest"; exercise: string; from: number | null; to: number }
  | { kind: "setsAdded"; exercise: string; from: number; to: number }
  | { kind: "exerciseAdded"; exercise: string };

type PlanExercise = RoutineForEditor["exercises"][number];
type PlanSet = PlanExercise["sets"][number];
type Done = ActivityInput["exercises"][number];
type DoneSet = Done["sets"][number];
type InputExercise = RoutineInput["exercises"][number];
type InputSet = InputExercise["sets"][number];

const MAX_SETS = 30;
const MAX_EXERCISES = 40;

const sameDrops = (a: DropStep[] | undefined, b: DropStep[] | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

const sameSet = (p: PlanSet, d: DoneSet) =>
  p.kind === d.kind && p.targetReps === d.reps && p.targetDurationSeconds === d.durationSeconds && p.targetWeightKg === d.weightKg && sameDrops(p.targetDrops, d.drops);

const keepSet = (p: PlanSet): InputSet => ({
  id: p.id,
  kind: p.kind,
  targetReps: p.targetReps,
  targetDurationSeconds: p.targetDurationSeconds,
  targetWeightKg: p.targetWeightKg,
  targetDrops: p.targetDrops,
  restSeconds: p.restSeconds,
});

const newSet = (d: DoneSet): InputSet => ({
  kind: d.kind,
  targetReps: d.reps,
  targetDurationSeconds: d.durationSeconds,
  targetWeightKg: d.weightKg,
  targetDrops: d.drops?.length ? d.drops : undefined,
  restSeconds: null,
});

/** Descanso común de las series hechas; `null` si no todas tienen el mismo. */
function sharedRest(sets: DoneSet[]): number | null {
  const first = sets[0]?.restSeconds ?? null;
  return sets.every((s) => (s.restSeconds ?? null) === first) ? first : null;
}

/** Un ejercicio hecho, como ejercicio de rutina. Las notas son de ese día: no pasan. */
const newExercise = (d: Done): InputExercise => ({ exerciseId: d.exerciseId, notes: null, restSeconds: sharedRest(d.sets), sets: d.sets.slice(0, MAX_SETS).map(newSet) });

/** Une cada ejercicio hecho con el de la rutina: primero por enlace, después por ejercicio. Cada uno se usa una vez. */
function pairExercises(plan: PlanExercise[], done: DoneExercise[]) {
  const byPlan = new Map<PlanExercise, DoneExercise>();
  const taken = new Set<DoneExercise>();
  for (const match of [
    (p: PlanExercise, d: DoneExercise) => !!p.id && p.id === d.routineExerciseId && p.exercise.id === d.exerciseId,
    (p: PlanExercise, d: DoneExercise) => p.exercise.id === d.exerciseId,
  ]) {
    for (const p of plan) {
      if (byPlan.has(p)) continue;
      const d = done.find((x) => !taken.has(x) && match(p, x));
      if (!d) continue;
      byPlan.set(p, d);
      taken.add(d);
    }
  }
  return { byPlan, added: done.filter((d) => !taken.has(d) && d.sets.length > 0) };
}

/** Une las series: por enlace y, las que no tienen, con una igual que haya quedado libre (así repetir no suma dos veces). */
function pairSets(plan: PlanSet[], done: DoneSet[]) {
  const byPlan = new Map<PlanSet, DoneSet>();
  const added: DoneSet[] = [];
  const loose: DoneSet[] = [];
  for (const d of done) {
    const p = d.routineSetId ? plan.find((x) => x.id === d.routineSetId && !byPlan.has(x)) : undefined;
    if (p) byPlan.set(p, d);
    else loose.push(d);
  }
  for (const d of loose) {
    const p = plan.find((x) => !byPlan.has(x) && sameSet(x, d));
    if (p) byPlan.set(p, d);
    else added.push(d);
  }
  return { byPlan, added };
}

export function mergeWorkoutIntoRoutine(routine: RoutineForEditor, done: DoneExercise[]): { changes: RoutineChange[]; next: RoutineInput } {
  const changes: RoutineChange[] = [];
  const { byPlan, added } = pairExercises(routine.exercises, done);

  const exercises = routine.exercises.map<InputExercise>((p) => {
    const base: InputExercise = { id: p.id, exerciseId: p.exercise.id, superset: p.superset, notes: p.notes, restSeconds: p.restSeconds, sets: p.sets.map(keepSet) };
    const d = byPlan.get(p);
    if (!d) return base;
    const exercise = p.exercise.name;
    const labels = setLabels(p.sets);
    const pairs = pairSets(p.sets, d.sets);

    const sets = p.sets.map<InputSet>((ps, i) => {
      const out = keepSet(ps);
      const ds = pairs.byPlan.get(ps);
      if (!ds) return out;
      const set = labels[i];
      if (ds.kind !== ps.kind) {
        changes.push({ kind: "type", exercise, set, from: ps.kind, to: ds.kind });
        out.kind = ds.kind;
      }
      // Un dato que hoy no se cargó no borra el de la rutina.
      if (ds.weightKg !== null && ds.weightKg !== ps.targetWeightKg) {
        changes.push({ kind: "weight", exercise, set, from: ps.targetWeightKg, to: ds.weightKg });
        out.targetWeightKg = ds.weightKg;
      }
      if (ds.reps !== null && ds.reps !== ps.targetReps) {
        changes.push({ kind: "reps", exercise, set, from: ps.targetReps, to: ds.reps });
        out.targetReps = ds.reps;
      }
      if (ds.durationSeconds !== null && ds.durationSeconds !== ps.targetDurationSeconds) {
        changes.push({ kind: "seconds", exercise, set, from: ps.targetDurationSeconds, to: ds.durationSeconds });
        out.targetDurationSeconds = ds.durationSeconds;
      }
      if (ds.kind === "drop" && ds.drops?.length && !sameDrops(ps.targetDrops, ds.drops)) {
        changes.push({ kind: "drops", exercise, set, to: ds.drops });
        out.targetDrops = ds.drops;
      }
      return out;
    });

    const extra = pairs.added.slice(0, MAX_SETS - sets.length);
    if (extra.length > 0) {
      changes.push({ kind: "setsAdded", exercise, from: sets.length, to: sets.length + extra.length });
      sets.push(...extra.map(newSet));
    }

    // El descanso cambia solo si todas las series hechas tienen el mismo y es distinto del de la rutina.
    const rest = sharedRest(d.sets);
    const ownRests = p.sets.some((s) => s.restSeconds !== null);
    if (rest !== null && !ownRests && rest !== p.restSeconds) {
      changes.push({ kind: "rest", exercise, from: p.restSeconds, to: rest });
      base.restSeconds = rest;
    }
    return { ...base, sets };
  });

  for (const d of added.slice(0, MAX_EXERCISES - exercises.length)) {
    changes.push({ kind: "exerciseAdded", exercise: d.exerciseName });
    exercises.push(newExercise(d));
  }

  return { changes, next: { name: routine.name, notes: routine.notes, exercises } };
}

/** La rutina que queda de un entrenamiento sin rutina: lo mismo que se hizo. Si las series descansaron distinto, cada una lleva el suyo. */
export function routineFromWorkout(name: string, done: Done[]): RoutineInput {
  // El entrenamiento no guarda el descanso de cada superserie: queda el de su último ejercicio.
  const restOf = new Map(done.flatMap((d) => (d.supersetGroup ? [[d.supersetGroup, ownRest({ restSeconds: null, sets: d.sets })] as const] : [])));
  return {
    name,
    exercises: done.map((d) => {
      const superset = d.supersetGroup ? { group: d.supersetGroup, restSeconds: restOf.get(d.supersetGroup)! } : undefined;
      const e = { ...newExercise(d), ...(superset ? { superset } : {}) };
      return e.restSeconds === null ? { ...e, sets: e.sets.map((s, i) => ({ ...s, restSeconds: d.sets[i].restSeconds })) } : e;
    }),
  };
}

/**
 * Se puede ofrecer pasar lo hecho a la rutina: salió de una sola. Con dos (o algo a mano antes de cargarla) no se sabe de
 * cuál es cada cosa, y los ejercicios de una terminarían adentro de la otra.
 */
export const offersRoutineChanges = (d: Pick<WorkoutDraft, "routineId" | "mixed">) => d.routineId !== null && !d.mixed;

/** "cambiaste un peso", "cambiaste 3 pesos", "cambiaste 2 cosas". */
export function changesSummary(changes: RoutineChange[]): string {
  const n = changes.length;
  if (changes.every((c) => c.kind === "weight")) return n === 1 ? "cambiaste un peso" : `cambiaste ${n} pesos`;
  return n === 1 ? "cambiaste una cosa" : `cambiaste ${n} cosas`;
}

const restText = (s: number | null) => (s ? formatSeconds(s) : "sin descanso");

/** Un renglón de la hoja "Cambios en R". */
export function changeText(c: RoutineChange): { title: string; detail: string } {
  const title = "set" in c ? `${c.exercise} · serie ${c.set}` : c.exercise;
  switch (c.kind) {
    case "weight":
      return { title, detail: c.from === null ? `${formatKg(c.to)} kg` : `${formatKg(c.from)} → ${formatKg(c.to)} kg` };
    case "reps":
      return { title, detail: c.from === null ? `${c.to} repeticiones` : `${c.to} repeticiones en vez de ${c.from}` };
    case "seconds":
      return { title, detail: c.from === null ? `${c.to} segundos` : `${c.to} segundos en vez de ${c.from}` };
    case "type":
      return { title, detail: `${KIND_LABEL[c.to]} en vez de ${KIND_LABEL[c.from]}` };
    case "drops":
      return { title, detail: `Bajadas: ${c.to.map((d) => setText(d)).join(" → ")}` };
    case "rest":
      return { title, detail: `Descanso: ${restText(c.to)} en vez de ${restText(c.from)}` };
    case "setsAdded":
      return { title, detail: `${c.to} series en vez de ${c.from}` };
    case "exerciseAdded":
      return { title: `Sumaste ${c.exercise}`, detail: "Va al final de la rutina" };
  }
}
