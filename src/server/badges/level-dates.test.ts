import { expect, it } from "vitest";
import { levelDates } from "./level-dates";
import type { MetricActivity, MetricContext } from "./metrics";
import { BADGE_UNIT } from "./units";
import { METRIC_KEYS } from "./metrics";

const workout = (date: string, durationMinutes = 45): MetricActivity => ({
  id: date,
  startedAt: new Date(`${date}T21:00:00Z`),
  durationMinutes,
  categorySlug: "strength",
  hasPhoto: false,
  sets: [],
});
const ctx = (activities: MetricActivity[]): MetricContext => ({
  activities,
  timezone: "America/Argentina/Buenos_Aires",
  goals: [{ effectiveFrom: "1970-01-05", goal: 1 }],
  countsDaysFrom: null,
  now: new Date("2026-12-28T15:00:00Z"),
});
const days = (dates: Map<number, Date>) => [...dates].map(([level, d]) => [level, d.toISOString().slice(0, 10)]);

it("cada nivel lleva el día del entrenamiento que lo completó, aunque lleguen desordenados", () => {
  const all = [workout("2026-12-10"), workout("2026-12-01"), workout("2026-12-05"), workout("2026-12-20")];
  const levels = [{ level: 1, threshold: 2 }, { level: 2, threshold: 4 }, { level: 3, threshold: 9 }];
  expect(days(levelDates("total_workouts", {}, levels, ctx(all)))).toEqual([[1, "2026-12-05"], [2, "2026-12-20"]]);
});

it("un entrenamiento largo puede completar dos niveles el mismo día", () => {
  const levels = [{ level: 1, threshold: 60 }, { level: 2, threshold: 120 }];
  expect(days(levelDates("total_minutes", {}, levels, ctx([workout("2026-12-01", 30), workout("2026-12-02", 100)])))).toEqual([[1, "2026-12-02"], [2, "2026-12-02"]]);
});

it("la racha se completa con la última semana, no con la primera", () => {
  const all = [workout("2026-12-01"), workout("2026-12-08"), workout("2026-12-15")];
  expect(days(levelDates("best_goal_streak", {}, [{ level: 1, threshold: 2 }], ctx(all)))).toEqual([[1, "2026-12-08"]]);
});

it("lo que no es un entrenamiento se fecha con el momento que lo completó", () => {
  const at = (d: string) => new Date(`${d}T21:00:00Z`);
  const events = { season_titles: [at("2026-12-20"), at("2026-10-01")] };
  const levels = [{ level: 1, threshold: 1 }, { level: 2, threshold: 2 }, { level: 3, threshold: 5 }];
  expect(days(levelDates("season_titles", {}, levels, { ...ctx([]), events }))).toEqual([[1, "2026-10-01"], [2, "2026-12-20"]]);
});

it("sin entrenamientos no hay fechas", () => expect(levelDates("total_workouts", {}, [{ level: 1, threshold: 1 }], ctx([])).size).toBe(0));

it("toda métrica tiene su unidad", () => expect(Object.keys(BADGE_UNIT).sort()).toEqual([...METRIC_KEYS].sort()));
