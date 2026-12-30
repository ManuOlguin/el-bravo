import type { MuscleWeight } from "@/src/components/game";

/** Cuánto pesa cada grupo muscular en una rutina: series por porcentaje, sumado. El que más pesa, primero. */
export function routineMuscles(exercises: { sets: number; muscles: { groupKey: string; percentage: number }[] }[]): MuscleWeight[] {
  const total = new Map<string, number>();
  for (const e of exercises) {
    for (const m of e.muscles) total.set(m.groupKey, (total.get(m.groupKey) ?? 0) + e.sets * m.percentage);
  }
  return [...total]
    .filter(([, weight]) => weight > 0)
    .map(([groupKey, weight]) => ({ groupKey, weight }))
    .sort((a, b) => b.weight - a.weight || a.groupKey.localeCompare(b.groupKey));
}

/** Lo que hay que leer de `Routine` para `musclesOfRoutine`. */
export const routineMusclesSelect = {
  _count: { select: { sets: true } },
  exercise: { select: { muscles: { select: { percentage: true, muscle: { select: { groupKey: true } } } } } },
} as const;

type RoutineExerciseRow = { _count: { sets: number }; exercise: { muscles: { percentage: number; muscle: { groupKey: string } }[] } };

/** Los músculos de una rutina leída con `routineMusclesSelect`: los mismos que en la lista de rutinas, y por eso la misma portada. */
export const musclesOfRoutine = (exercises: RoutineExerciseRow[]): MuscleWeight[] =>
  routineMuscles(exercises.map((e) => ({ sets: e._count.sets, muscles: e.exercise.muscles.map((m) => ({ percentage: m.percentage, groupKey: m.muscle.groupKey })) })));
