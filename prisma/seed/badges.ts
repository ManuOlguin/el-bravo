import type { PrismaClient } from "@prisma/client";
import type { MetricKey, MetricParams } from "../../src/server/badges/metrics";

type SeedBadge = {
  code: string;
  name: string;
  description: string;
  metric: MetricKey;
  params: MetricParams;
  iconKey: string;
  /** Umbrales de Bronce, Plata, Oro y Platino. En la base, el rango es el nivel (índice + 1). */
  levels: [number, number, number, number];
};

/** El catálogo, por familia (roadmap D2; feedback 1, punto 7). El orden define `sortOrder`. */
export const BADGES: readonly SeedBadge[] = [
  // Constancia
  { code: "EL_PERSISTENTE", name: "El Persistente", description: "Entrenamientos registrados en total.", metric: "total_workouts", params: {}, iconKey: "flame", levels: [10, 50, 150, 300] },
  { code: "IMPARABLE", name: "Imparable", description: "Tu mejor racha de semanas cumpliendo tu objetivo.", metric: "best_goal_streak", params: {}, iconKey: "bolt", levels: [4, 8, 16, 26] },
  { code: "EL_CUMPLIDOR", name: "El Cumplidor", description: "Semanas en las que cumpliste tu objetivo, en total.", metric: "goal_weeks", params: {}, iconKey: "calendar-check", levels: [5, 20, 50, 100] },
  { code: "MARATONISTA", name: "Maratonista", description: "Minutos totales entrenados.", metric: "total_minutes", params: {}, iconKey: "clock", levels: [600, 3000, 10000, 20000] },
  { code: "A_FULL", name: "A Full", description: "Semanas en las que entrenaste 5 días o más.", metric: "full_weeks", params: { minDays: 5 }, iconKey: "star", levels: [1, 5, 15, 40] },
  { code: "FONDO_LARGO", name: "Fondo Largo", description: "Sesiones de 90 minutos o más.", metric: "long_workouts", params: { minMinutes: 90 }, iconKey: "hourglass", levels: [1, 10, 30, 75] },
  // Fuerza
  { code: "GYM_RAT", name: "Gym Rat", description: "Entrenamientos de fuerza, calistenia, crossfit o funcional.", metric: "category_workouts", params: { categories: ["strength", "calisthenics", "crossfit", "hiit_functional"] }, iconKey: "dumbbell", levels: [10, 50, 150, 300] },
  { code: "EL_PIERNAS", name: "El Piernas", description: "Series de ejercicios de piernas.", metric: "muscle_sets", params: { groupKey: "legs", minPercentage: 30 }, iconKey: "leg", levels: [50, 250, 1000, 2500] },
  { code: "SIX_PACK", name: "Six Pack", description: "Series de ejercicios de core.", metric: "muscle_sets", params: { groupKey: "core", minPercentage: 30 }, iconKey: "abs", levels: [50, 250, 1000, 2500] },
  { code: "EL_ROPERO", name: "El Ropero", description: "Series de ejercicios de espalda.", metric: "muscle_sets", params: { groupKey: "back", minPercentage: 30 }, iconKey: "back", levels: [50, 250, 1000, 2500] },
  { code: "LOS_TUBOS", name: "Los Tubos", description: "Series de ejercicios de brazos.", metric: "muscle_sets", params: { groupKey: "arms", minPercentage: 30 }, iconKey: "arm", levels: [50, 250, 1000, 2500] },
  { code: "PECHO_CALIENTE", name: "Pecho Caliente", description: "Series de ejercicios de pecho.", metric: "muscle_sets", params: { groupKey: "chest", minPercentage: 30 }, iconKey: "chest", levels: [40, 200, 800, 2000] },
  { code: "BUENA_PERCHA", name: "Buena Percha", description: "Series de ejercicios de hombros.", metric: "muscle_sets", params: { groupKey: "shoulders", minPercentage: 30 }, iconKey: "shoulders", levels: [40, 200, 800, 2000] },
  { code: "LA_GRUA", name: "La Grúa", description: "Kilos levantados en total (repeticiones por peso).", metric: "volume_kg", params: {}, iconKey: "weight", levels: [10000, 100000, 500000, 2000000] },
  { code: "REPERTORIO", name: "Repertorio", description: "Ejercicios distintos que hiciste.", metric: "distinct_exercises", params: {}, iconKey: "grid", levels: [10, 25, 50, 100] },
  // Actividades
  { code: "TODOTERRENO", name: "Todoterreno", description: "Tipos de actividad distintos que probaste.", metric: "distinct_categories", params: {}, iconKey: "compass", levels: [3, 5, 8, 12] },
  { code: "CORRE_FORREST", name: "Corre Forrest", description: "Salidas a correr (running o trail).", metric: "category_workouts", params: { categories: ["running", "trail_running"] }, iconKey: "run", levels: [5, 25, 75, 150] },
  { code: "PURA_CADENA", name: "Pura Cadena", description: "Salidas en bici o clases de spinning.", metric: "category_workouts", params: { categories: ["cycling", "indoor_cycling"] }, iconKey: "bike", levels: [5, 25, 75, 150] },
  { code: "EL_TIBURON", name: "El Tiburón", description: "Veces que fuiste a nadar.", metric: "category_workouts", params: { categories: ["swimming"] }, iconKey: "swim", levels: [5, 25, 75, 150] },
  { code: "EL_CAMINANTE", name: "El Caminante", description: "Caminatas y trekkings.", metric: "category_workouts", params: { categories: ["walking_trekking"] }, iconKey: "mountain", levels: [5, 25, 75, 150] },
  { code: "MODO_ZEN", name: "Modo Zen", description: "Clases de yoga o pilates.", metric: "category_workouts", params: { categories: ["yoga_pilates"] }, iconKey: "yoga", levels: [5, 25, 75, 150] },
  { code: "EL_PICADITO", name: "El Picadito", description: "Partidos de fútbol.", metric: "category_workouts", params: { categories: ["football"] }, iconKey: "ball", levels: [5, 25, 75, 150] },
  // Horarios
  { code: "MADRUGADOR", name: "Madrugador", description: "Entrenamientos antes de las 8 de la mañana.", metric: "early_workouts", params: { beforeHour: 8 }, iconKey: "sunrise", levels: [5, 25, 75, 150] },
  { code: "EL_BUHO", name: "El Búho", description: "Entrenamientos después de las 9 de la noche.", metric: "late_workouts", params: { fromHour: 21 }, iconKey: "moon", levels: [5, 25, 75, 150] },
  { code: "SIN_FINDE", name: "Sin Finde", description: "Entrenamientos de sábado o domingo.", metric: "weekend_workouts", params: {}, iconKey: "sun", levels: [5, 25, 75, 150] },
  { code: "LUNES_SIN_EXCUSAS", name: "Lunes sin Excusas", description: "Lunes en los que entrenaste.", metric: "weekday_days", params: { weekday: 1 }, iconKey: "flag", levels: [4, 12, 30, 60] },
  // Con la gente
  { code: "LA_HINCHADA", name: "La Hinchada", description: "Entrenamientos de otros a los que reaccionaste.", metric: "reactions_given", params: {}, iconKey: "heart", levels: [10, 50, 200, 500] },
  { code: "EL_APLAUDIDO", name: "El Aplaudido", description: "Reacciones que recibieron tus entrenamientos.", metric: "reactions_received", params: {}, iconKey: "burst", levels: [10, 50, 200, 500] },
  { code: "FOTO_O_NO_PASO", name: "Foto o No Pasó", description: "Entrenamientos con foto.", metric: "photo_workouts", params: {}, iconKey: "camera", levels: [5, 25, 75, 150] },
  { code: "EL_PROFE", name: "El Profe", description: "Veces que alguien copió una rutina tuya.", metric: "routine_copies", params: {}, iconKey: "copy", levels: [1, 3, 10, 25] },
  // Temporadas
  { code: "DE_LA_CASA", name: "De la Casa", description: "Temporadas terminadas en las que entrenaste.", metric: "seasons_finished", params: {}, iconKey: "ticket", levels: [1, 3, 8, 20] },
  { code: "AL_PODIO", name: "Al Podio", description: "Temporadas de cuatro o más personas que terminaste entre los tres primeros.", metric: "season_podiums", params: {}, iconKey: "podium", levels: [1, 3, 8, 15] },
  { code: "CAMPEON", name: "Campeón", description: "Temporadas que ganaste.", metric: "season_titles", params: {}, iconKey: "crown", levels: [1, 2, 5, 10] },
  { code: "VITRINA_LLENA", name: "Vitrina Llena", description: "Premios de temporada que ganaste.", metric: "season_awards", params: {}, iconKey: "trophy", levels: [1, 5, 15, 40] },
];

/**
 * Upsert idempotente por `code`. Los niveles se reemplazan en cada corrida (se borran los que sobran)
 * y las insignias que ya no están en `BADGES` quedan inactivas (no se borran: tienen `UserBadge`).
 * `db` es opcional para poder sembrar desde los tests de integración con el cliente de la app.
 */
export async function seedBadges(db?: PrismaClient): Promise<number> {
  const client = db ?? (await import("./db")).prisma;
  for (const [i, b] of BADGES.entries()) {
    const data = {
      name: b.name,
      description: b.description,
      metric: b.metric,
      params: b.params,
      iconKey: b.iconKey,
      sortOrder: i + 1,
      isActive: true,
    };
    const badge = await client.badge.upsert({ where: { code: b.code }, update: data, create: { code: b.code, ...data } });
    for (const [j, threshold] of b.levels.entries()) {
      const level = j + 1;
      await client.badgeLevel.upsert({
        where: { badgeId_level: { badgeId: badge.id, level } },
        update: { threshold },
        create: { badgeId: badge.id, level, threshold },
      });
    }
    await client.badgeLevel.deleteMany({ where: { badgeId: badge.id, level: { gt: b.levels.length } } });
  }
  await client.badge.updateMany({ where: { code: { notIn: BADGES.map((b) => b.code) } }, data: { isActive: false } });
  return BADGES.length;
}
