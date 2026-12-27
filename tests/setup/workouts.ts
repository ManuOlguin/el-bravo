import type { ActivityInput, SetInput } from "@/src/schemas/workout";
import { prisma } from "./db";

/** Dos usuarios, una categoría y dos ejercicios con peso, para tests de entrenamientos hechos con rutinas. */
export async function workoutFixtures() {
  const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });
  const other = await prisma.user.create({ data: { email: "b@b.com", passwordHash: "x", name: "B" } });
  const cat = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza", usesExercises: true } });
  const bench = await prisma.exercise.create({ data: { slug: "press-banca", name: "Press banca" } });
  const row = await prisma.exercise.create({ data: { slug: "remo", name: "Remo" } });
  return { user, other, cat, bench, row };
}

/** Serie objetivo de una rutina. */
export const target = { kind: "normal" as const, targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, restSeconds: null };

/** Serie hecha en un entrenamiento. */
export const done = (over: Partial<SetInput> = {}): SetInput => ({ kind: "normal", reps: 10, durationSeconds: null, weightKg: 40, restSeconds: null, completed: true, ...over });

export const workout = (catId: string, routineId: string | null, exercises: ActivityInput["exercises"], over: Partial<ActivityInput> = {}): ActivityInput => ({
  clientRequestId: "r1", activityCategoryId: catId, localDate: "2026-12-26", localTime: "18:00", durationMinutes: 40, routineId, notes: null, exercises, ...over,
});
