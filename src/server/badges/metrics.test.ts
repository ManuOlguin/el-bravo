import { describe, it, expect } from "vitest";
import { computeMetric, type MetricActivity } from "./metrics";
import { zonedToUtc, addDays } from "@/src/lib/time";

const TZ = "America/Argentina/Buenos_Aires";
let seq = 0;

function act(
  localDate: string,
  localTime = "18:00",
  over: Partial<Omit<MetricActivity, "startedAt">> = {}
): MetricActivity {
  return {
    id: `a${++seq}`,
    startedAt: zonedToUtc(localDate, localTime, TZ),
    durationMinutes: 45,
    categorySlug: "strength",
    hasPhoto: false,
    sets: [],
    ...over,
  };
}

const ctx = (activities: MetricActivity[], goal = 3, countsDaysFrom: string | null = null) => ({
  activities,
  timezone: TZ,
  goals: [{ effectiveFrom: "1970-01-05", goal }],
  countsDaysFrom,
  now: new Date("2026-12-31T12:00:00Z"),
});

describe("computeMetric", () => {
  it("total_workouts cuenta todas las actividades", () => {
    expect(computeMetric("total_workouts", {}, ctx([]))).toBe(0);
    expect(computeMetric("total_workouts", {}, ctx([act("2026-10-01"), act("2026-10-02")]))).toBe(2);
  });

  it("category_workouts cuenta solo las categorías pedidas", () => {
    const acts = [
      act("2026-10-01", "18:00", { categorySlug: "running" }),
      act("2026-10-02", "18:00", { categorySlug: "trail_running" }),
      act("2026-10-03", "18:00", { categorySlug: "strength" }),
    ];
    expect(computeMetric("category_workouts", { categories: ["running", "trail_running"] }, ctx(acts))).toBe(2);
    expect(computeMetric("category_workouts", {}, ctx(acts))).toBe(0);
  });

  describe("best_goal_streak", () => {
    // Semanas que arrancan el lunes 2026-09-07
    const weeks = (counts: number[]) => {
      const out: MetricActivity[] = [];
      counts.forEach((n, w) => {
        for (let i = 0; i < n; i++) out.push(act(addDays("2026-09-07", w * 7 + i)));
      });
      return out;
    };

    it("devuelve la MEJOR racha histórica, no la actual", () => {
      expect(computeMetric("best_goal_streak", {}, ctx(weeks([2, 2, 0, 2, 2, 2]), 2))).toBe(3);
    });

    it("doble turno: cumple antes del corte y no después", () => {
      const acts = ["2026-09-07", "2026-09-14"].flatMap((d) => [act(d, "08:00"), act(d, "19:00")]);
      expect(computeMetric("best_goal_streak", {}, ctx(acts, 2))).toBe(2);
      expect(computeMetric("best_goal_streak", {}, ctx(acts, 2, "2026-09-14"))).toBe(1);
    });

    it("subir el objetivo no borra la racha ganada con el anterior", () => {
      const goals = [{ effectiveFrom: "1970-01-05", goal: 2 }, { effectiveFrom: "2026-09-21", goal: 6 }];
      expect(computeMetric("best_goal_streak", {}, { ...ctx(weeks([2, 2, 2])), goals })).toBe(2);
    });

    it("una semana bajo el objetivo corta la racha", () => {
      expect(computeMetric("best_goal_streak", {}, ctx(weeks([2, 2, 1, 2]), 2))).toBe(2);
    });

    it("sin actividades es 0", () => {
      expect(computeMetric("best_goal_streak", {}, ctx([], 2))).toBe(0);
    });

    it("el domingo 23:30 en Argentina cuenta para esa semana, no la siguiente", () => {
      // lunes 2026-09-07 + domingo 2026-09-13 23:30 (= lunes 02:30 UTC) → 2 en la misma semana
      const acts = [act("2026-09-07", "10:00"), act("2026-09-13", "23:30")];
      expect(computeMetric("best_goal_streak", {}, ctx(acts, 2))).toBe(1);
    });
  });

  describe("muscle_sets", () => {
    const set = (completed: boolean, groups: { groupKey: string; percentage: number }[]) => ({
      completed,
      exerciseId: "e1",
      volumeKg: 0,
      muscleGroups: groups,
    });

    it("cuenta series completas de ejercicios con ≥ 30 % del grupo", () => {
      const legs60 = [{ groupKey: "legs", percentage: 60 }, { groupKey: "core", percentage: 40 }];
      const a = act("2026-10-01", "18:00", {
        sets: [set(true, legs60), set(true, legs60), set(true, legs60), set(false, legs60)],
      });
      expect(computeMetric("muscle_sets", { groupKey: "legs", minPercentage: 30 }, ctx([a]))).toBe(3);
    });

    it("un ejercicio con 20 % del grupo no suma", () => {
      const a = act("2026-10-01", "18:00", { sets: [set(true, [{ groupKey: "legs", percentage: 20 }])] });
      expect(computeMetric("muscle_sets", { groupKey: "legs", minPercentage: 30 }, ctx([a]))).toBe(0);
    });

    it("usa 30 % por defecto y suma músculos del mismo grupo", () => {
      const a = act("2026-10-01", "18:00", {
        sets: [set(true, [{ groupKey: "legs", percentage: 20 }, { groupKey: "legs", percentage: 15 }])],
      });
      expect(computeMetric("muscle_sets", { groupKey: "legs" }, ctx([a]))).toBe(1);
    });

    it("sin groupKey es 0", () => {
      const a = act("2026-10-01", "18:00", { sets: [set(true, [{ groupKey: "legs", percentage: 100 }])] });
      expect(computeMetric("muscle_sets", {}, ctx([a]))).toBe(0);
    });
  });

  it("todas las 'Otra' cuentan como un solo tipo", () => {
    const acts = [act("2026-10-01", "18:00", { categorySlug: "other" }), act("2026-10-02", "18:00", { categorySlug: "other" })];
    expect(computeMetric("distinct_categories", {}, ctx(acts))).toBe(1);
  });

  it("distinct_categories cuenta categorías distintas", () => {
    const acts = [
      act("2026-10-01", "18:00", { categorySlug: "running" }),
      act("2026-10-02", "18:00", { categorySlug: "running" }),
      act("2026-10-03", "18:00", { categorySlug: "yoga_pilates" }),
    ];
    expect(computeMetric("distinct_categories", {}, ctx(acts))).toBe(2);
  });

  it("total_minutes suma la duración", () => {
    const acts = [act("2026-10-01", "18:00", { durationMinutes: 30 }), act("2026-10-02", "18:00", { durationMinutes: 75 })];
    expect(computeMetric("total_minutes", {}, ctx(acts))).toBe(105);
  });

  it("early_workouts: 07:59 local cuenta y 08:00 no", () => {
    const acts = [act("2026-10-01", "07:59"), act("2026-10-02", "08:00"), act("2026-10-03", "05:00")];
    expect(computeMetric("early_workouts", { beforeHour: 8 }, ctx(acts))).toBe(2);
    expect(computeMetric("early_workouts", {}, ctx(acts))).toBe(2);
    expect(computeMetric("early_workouts", { beforeHour: 6 }, ctx(acts))).toBe(1);
  });

  it("goal_weeks suma todas las cumplidas, aunque una floja las corte", () => {
    const acts = ["2026-09-07", "2026-09-08", "2026-09-14", "2026-09-21", "2026-09-22"].map((d) => act(d));
    expect(computeMetric("goal_weeks", {}, ctx(acts, 2))).toBe(2);
    expect(computeMetric("best_goal_streak", {}, ctx(acts, 2))).toBe(1);
  });

  it("full_weeks cuenta días distintos y no premia más de 5", () => {
    const week = (monday: string, days: number) => Array.from({ length: days }, (_, i) => act(addDays(monday, i)));
    expect(computeMetric("full_weeks", { minDays: 5 }, ctx([...week("2026-09-07", 5), ...week("2026-09-14", 7), ...week("2026-09-21", 4), act("2026-09-21", "08:00")]))).toBe(2);
  });

  it("long_workouts: 90 minutos justos cuentan", () => {
    const acts = [89, 90, 120].map((durationMinutes) => act("2026-10-01", "18:00", { durationMinutes }));
    expect(computeMetric("long_workouts", { minMinutes: 90 }, ctx(acts))).toBe(2);
  });

  it("volume_kg y distinct_exercises miran solo las series completas", () => {
    const s = (exerciseId: string, volumeKg: number, completed = true) => ({ completed, exerciseId, volumeKg, muscleGroups: [] });
    const acts = [act("2026-10-01", "18:00", { sets: [s("banca", 480.4), s("banca", 400.2), s("remo", 300, false)] }), act("2026-10-02", "18:00", { sets: [s("prensa", 1000)] })];
    expect(computeMetric("volume_kg", {}, ctx(acts))).toBe(1881);
    expect(computeMetric("distinct_exercises", {}, ctx(acts))).toBe(2);
  });

  it("late_workouts: 21:00 cuenta y 20:59 no", () => {
    expect(computeMetric("late_workouts", { fromHour: 21 }, ctx([act("2026-10-01", "20:59"), act("2026-10-01", "21:00"), act("2026-10-01", "23:30")]))).toBe(2);
  });

  it("fin de semana y lunes van por el día local; dos el mismo lunes son uno", () => {
    // El domingo 23:30 de Argentina ya es lunes en UTC.
    const acts = [act("2026-10-03"), act("2026-10-04", "23:30"), act("2026-10-05", "08:00"), act("2026-10-05", "19:00"), act("2026-10-06")];
    expect(computeMetric("weekend_workouts", {}, ctx(acts))).toBe(2);
    expect(computeMetric("weekday_days", { weekday: 1 }, ctx(acts))).toBe(1);
  });

  it("photo_workouts cuenta entrenamientos, no fotos", () => {
    expect(computeMetric("photo_workouts", {}, ctx([act("2026-10-01", "18:00", { hasPhoto: true }), act("2026-10-02")]))).toBe(1);
  });

  it("lo que no sale de los entrenamientos es cuántas veces pasó", () => {
    expect(computeMetric("reactions_given", {}, { ...ctx([]), events: { reactions_given: [new Date(), new Date()] } })).toBe(2);
    expect(computeMetric("season_titles", {}, ctx([]))).toBe(0);
  });
});
