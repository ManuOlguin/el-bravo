/**
 * Lo que suma a una insignia y no es un entrenamiento: reacciones, copias de rutinas y temporadas.
 * Cada métrica es una lista de momentos: el número es cuántos hay y el rango se gana en el que lo completa. Puro.
 */
export type EventMetric =
  | "reactions_given"
  | "reactions_received"
  | "routine_copies"
  | "seasons_finished"
  | "season_podiums"
  | "season_titles"
  | "season_awards";
export type BadgeEvents = Partial<Record<EventMetric, Date[]>>;

/** Con menos gente que esto, terminar entre los tres primeros no dice nada. */
export const PODIUM_MIN_PEOPLE = 4;
/** Ganar pide haberle ganado a alguien. */
export const TITLE_MIN_PEOPLE = 2;

export type SeasonResult = {
  at: Date;
  rank: number;
  /** Los entrenamientos de la persona en la temporada. */
  activities: number;
  /** Cuántos compitieron y entrenaron, con la persona incluida. */
  people: number;
};

export function seasonEvents(results: SeasonResult[]): BadgeEvents {
  const trained = results.filter((r) => r.activities > 0);
  const dates = (list: SeasonResult[]) => list.map((r) => r.at);
  return {
    seasons_finished: dates(trained),
    season_podiums: dates(trained.filter((r) => r.rank <= 3 && r.people >= PODIUM_MIN_PEOPLE)),
    season_titles: dates(trained.filter((r) => r.rank === 1 && r.people >= TITLE_MIN_PEOPLE)),
  };
}

/** La primera vez de cada clave: varias reacciones al mismo entrenamiento, o dos copias de la misma rutina, son una. */
export function firstOfEach<T>(rows: T[], keyOf: (row: T) => string, dateOf: (row: T) => Date): Date[] {
  const first = new Map<string, Date>();
  for (const row of rows) {
    const key = keyOf(row);
    const at = dateOf(row);
    const known = first.get(key);
    if (!known || at < known) first.set(key, at);
  }
  return [...first.values()];
}
