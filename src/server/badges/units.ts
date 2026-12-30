/** Qué cuenta cada insignia, para decir "Llevás 24 entrenamientos". Puro. */
import type { MetricKey } from "./metrics";

export type BadgeUnit = { one: string; many: string };

const unit = (one: string, many: string): BadgeUnit => ({ one, many });
const WORKOUTS = unit("entrenamiento", "entrenamientos");
const WEEKS = unit("semana", "semanas");
const REACTIONS = unit("reacción", "reacciones");
const SEASONS = unit("temporada", "temporadas");

export const BADGE_UNIT: Record<MetricKey, BadgeUnit> = {
  total_workouts: WORKOUTS,
  category_workouts: WORKOUTS,
  best_goal_streak: WEEKS,
  goal_weeks: WEEKS,
  full_weeks: WEEKS,
  long_workouts: unit("sesión", "sesiones"),
  muscle_sets: unit("serie", "series"),
  volume_kg: unit("kg", "kg"),
  distinct_exercises: unit("ejercicio", "ejercicios"),
  distinct_categories: unit("actividad", "actividades"),
  total_minutes: unit("min", "min"),
  early_workouts: WORKOUTS,
  late_workouts: WORKOUTS,
  weekend_workouts: WORKOUTS,
  weekday_days: unit("día", "días"),
  photo_workouts: WORKOUTS,
  reactions_given: REACTIONS,
  reactions_received: REACTIONS,
  routine_copies: unit("copia", "copias"),
  seasons_finished: SEASONS,
  season_podiums: unit("podio", "podios"),
  season_titles: SEASONS,
  season_awards: unit("premio", "premios"),
};

/** Las que se cuentan distinto que su métrica: "5 salidas", "4 lunes". */
const BY_CODE: Record<string, BadgeUnit> = {
  CORRE_FORREST: unit("salida", "salidas"),
  PURA_CADENA: unit("salida", "salidas"),
  EL_TIBURON: unit("vez", "veces"),
  EL_CAMINANTE: unit("caminata", "caminatas"),
  MODO_ZEN: unit("clase", "clases"),
  EL_PICADITO: unit("partido", "partidos"),
  LUNES_SIN_EXCUSAS: unit("lunes", "lunes"),
};

export const unitOf = (code: string, metric: MetricKey): BadgeUnit => BY_CODE[code] ?? BADGE_UNIT[metric];
