/** Qué cuenta cada insignia, para decir "Llevás 24 entrenamientos". Puro. */
import type { MetricKey } from "./metrics";

export type BadgeUnit = { one: string; many: string };

export const BADGE_UNIT: Record<MetricKey, BadgeUnit> = {
  total_workouts: { one: "entrenamiento", many: "entrenamientos" },
  category_workouts: { one: "entrenamiento", many: "entrenamientos" },
  best_goal_streak: { one: "semana", many: "semanas" },
  muscle_sets: { one: "serie", many: "series" },
  distinct_categories: { one: "actividad", many: "actividades" },
  total_minutes: { one: "min", many: "min" },
  early_workouts: { one: "entrenamiento", many: "entrenamientos" },
};
