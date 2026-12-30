import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_TZ, addDays, zonedToUtc, type LocalDate } from "@/src/lib/time";
import { computeMuscleMinutes, computePersonalRecords, computeUserStats, type MuscleRef, type StatsActivity, type StatsSet } from "./compute";

const AR = DEFAULT_TZ;
// Miércoles 4/11/2026 12:00 AR → semana actual = lunes 2026-11-02.
const NOW = zonedToUtc("2026-11-04", "12:00", AR);
const W0 = "2026-11-02"; // semana actual
const week = (n: number): LocalDate => addDays(W0, -7 * n); // lunes de hace n semanas

let seq = 0;
function act(date: LocalDate, opts: Partial<Omit<StatsActivity, "id" | "startedAt">> & { time?: string; tz?: string } = {}): StatsActivity {
  const { time = "18:00", tz = AR, ...rest } = opts;
  return {
    id: `a${++seq}`,
    startedAt: zonedToUtc(date, time, tz),
    durationMinutes: 45,
    categoryId: "gym",
    categoryName: "Gimnasio",
    volumeKg: 0,
    sets: 0,
    ...rest,
  };
}
/** `n` actividades en días distintos de la semana `w` (lunes, martes…). */
const inWeek = (w: LocalDate, n: number, opts?: Parameters<typeof act>[1]) => Array.from({ length: n }, (_, i) => act(addDays(w, i), opts));

const ctx = (goal = 3, countsDaysFrom: string | null = null) => ({
  tz: AR,
  goals: [{ effectiveFrom: "1970-01-05", goal }],
  countsDaysFrom,
  now: NOW,
});

describe("activeWeeksStreak (semanas activas, bug N−1 de v1)", () => {
  it("4 semanas consecutivas con actividad, incluida la actual → 4", () => {
    const s = computeUserStats([...inWeek(week(3), 1), ...inWeek(week(2), 1), ...inWeek(week(1), 1), ...inWeek(W0, 1)], ctx());
    expect(s.activeWeeksStreak).toBe(4);
  });

  it("un hueco de una semana corta la racha: [x, x, -, x, x(actual)] → 2", () => {
    const s = computeUserStats([...inWeek(week(4), 1), ...inWeek(week(3), 1), ...inWeek(week(1), 1), ...inWeek(W0, 1)], ctx());
    expect(s.activeWeeksStreak).toBe(2);
  });

  it("la semana actual sin actividad todavía no corta la racha: [x, x, x, -(actual)] → 3", () => {
    const s = computeUserStats([...inWeek(week(3), 2), ...inWeek(week(2), 1), ...inWeek(week(1), 1)], ctx());
    expect(s.activeWeeksStreak).toBe(3);
  });

  it("si la semana pasada también está vacía, la racha es 0", () => {
    const s = computeUserStats([...inWeek(week(3), 1), ...inWeek(week(2), 1)], ctx());
    expect(s.activeWeeksStreak).toBe(0);
  });
});

describe("zona horaria del usuario, no la del proceso", () => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "Europe/Madrid";
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it("domingo 23:30 AR cuenta para su semana aunque el proceso corra en Europe/Madrid", () => {
    // Domingo 1/11 23:30 AR = lunes 2/11 03:30 en Madrid: v1 la contaba en la semana actual.
    const sunday = act(addDays(W0, -1), { time: "23:30" });
    const s = computeUserStats([...inWeek(week(2), 1), sunday], ctx());
    expect(s.thisWeek.workouts).toBe(0);
    expect(s.activeWeeksStreak).toBe(2);
    expect(s.byWeekday).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(s.weekly.at(-2)).toEqual({ weekKey: week(1), workouts: 1, minutes: 45 });
  });

  it("los días de la semana actual son fechas locales del usuario", () => {
    const s = computeUserStats([act(W0, { time: "23:30" }), act(addDays(W0, 2), { time: "00:15" })], ctx());
    expect(s.thisWeek.days).toEqual([
      { date: "2026-11-02", count: 1 },
      { date: "2026-11-03", count: 0 },
      { date: "2026-11-04", count: 1 },
      { date: "2026-11-05", count: 0 },
      { date: "2026-11-06", count: 0 },
      { date: "2026-11-07", count: 0 },
      { date: "2026-11-08", count: 0 },
    ]);
  });
});

describe("rachas de objetivo semanal", () => {
  it("objetivo 3 con semanas [3, 3, 2 (actual, en curso)] → currentStreakWeeks 2", () => {
    const s = computeUserStats([...inWeek(week(2), 3), ...inWeek(week(1), 3), ...inWeek(W0, 2)], ctx(3));
    expect(s.currentStreakWeeks).toBe(2);
    expect(s.thisWeek).toMatchObject({ weekKey: W0, workouts: 2, done: 2, goal: 3 });
  });

  it("si la actual ya cumple, suma a la racha", () => {
    const s = computeUserStats([...inWeek(week(1), 3), ...inWeek(W0, 3)], ctx(3));
    expect(s.currentStreakWeeks).toBe(2);
  });

  it("mejor racha histórica y total de semanas cumplidas", () => {
    const acts = [
      ...inWeek(week(8), 2), ...inWeek(week(7), 2), ...inWeek(week(6), 2), // racha de 3
      ...inWeek(week(5), 1),
      ...inWeek(week(2), 2), ...inWeek(week(1), 2), // racha actual de 2
    ];
    const s = computeUserStats(acts, ctx(2));
    expect(s.bestStreakWeeks).toBe(3);
    expect(s.perfectWeeks).toBe(5);
    expect(s.currentStreakWeeks).toBe(2);
  });
});

describe("totales, promedios y series", () => {
  it("weekly devuelve 12 entradas (de la más vieja a la actual) aunque haya semanas vacías", () => {
    const s = computeUserStats([act(addDays(week(5), 2), { durationMinutes: 30 })], ctx());
    expect(s.weekly).toHaveLength(12);
    expect(s.weekly[0].weekKey).toBe(week(11));
    expect(s.weekly[11].weekKey).toBe(W0);
    expect(s.weekly.filter((w) => w.workouts > 0)).toEqual([{ weekKey: week(5), workouts: 1, minutes: 30 }]);
  });

  it("sin actividades: todo en cero", () => {
    const s = computeUserStats([], ctx());
    expect(s.totals).toEqual({ workouts: 0, minutes: 0, volumeKg: 0, sets: 0 });
    expect(s.averages).toEqual({ workoutsPerWeek: 0, minutesPerWorkout: 0 });
    expect(s.weekly).toHaveLength(12);
    expect(s.byCategory).toEqual([]);
    expect(s.byWeekday).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([s.currentStreakWeeks, s.activeWeeksStreak, s.bestStreakWeeks, s.perfectWeeks, s.longestWorkoutMinutes]).toEqual([0, 0, 0, 0, 0]);
  });

  it("totales de por vida, sesión más larga y categorías ordenadas por minutos", () => {
    const acts = [
      act(addDays(week(20), 1), { durationMinutes: 120, categoryId: "run", categoryName: "Running" }),
      act(addDays(week(1), 0), { durationMinutes: 60, volumeKg: 1000.5, sets: 10 }),
      act(addDays(week(1), 2), { durationMinutes: 30, volumeKg: 500, sets: 5 }),
    ];
    const s = computeUserStats(acts, ctx());
    expect(s.totals).toEqual({ workouts: 3, minutes: 210, volumeKg: 1500.5, sets: 15 });
    expect(s.longestWorkoutMinutes).toBe(120);
    // Rango por defecto: 12 semanas → la de running (hace 20 semanas) no entra en byCategory.
    expect(s.byCategory).toEqual([{ categoryId: "gym", name: "Gimnasio", workouts: 2, minutes: 90 }]);
    expect(computeUserStats(acts, { ...ctx(), range: "all" }).byCategory).toEqual([
      { categoryId: "run", name: "Running", workouts: 1, minutes: 120 },
      { categoryId: "gym", name: "Gimnasio", workouts: 2, minutes: 90 },
    ]);
  });

  it("promedios de las últimas 12 semanas, sin contar semanas anteriores al primer entrenamiento", () => {
    // Primer entrenamiento hace 3 semanas → ventana de 4 semanas (incluida la actual).
    const acts = [...inWeek(week(3), 2, { durationMinutes: 60 }), ...inWeek(week(1), 2, { durationMinutes: 30 })];
    const s = computeUserStats(acts, ctx());
    expect(s.averages).toEqual({ workoutsPerWeek: 1, minutesPerWorkout: 45 });
  });

  it("rango de 4 semanas y 'todo'", () => {
    const acts = [act(addDays(week(30), 0)), act(addDays(week(2), 0))];
    expect(computeUserStats(acts, { ...ctx(), range: "4w" }).weekly.map((w) => w.weekKey)).toEqual([week(3), week(2), week(1), W0]);
    const all = computeUserStats(acts, { ...ctx(), range: "all" }).weekly;
    expect(all).toHaveLength(31);
    expect(all[0]).toEqual({ weekKey: week(30), workouts: 1, minutes: 45 });
  });
});

describe("récords personales y balance muscular", () => {
  const set = (p: Partial<StatsSet>): StatsSet => ({
    activityId: "a1", exerciseId: "bench", exerciseName: "Press de banca", startedAt: zonedToUtc("2026-10-20", "18:00", AR),
    weightKg: null, reps: null, ...p,
  });

  it("mejor peso por ejercicio (y las reps de esa serie), ordenado por peso, top 10", () => {
    const prs = computePersonalRecords(
      [
        set({ weightKg: 80, reps: 8 }),
        set({ weightKg: 90, reps: 3, startedAt: zonedToUtc("2026-10-27", "23:30", AR) }),
        set({ weightKg: 90, reps: 5, startedAt: zonedToUtc("2026-10-28", "18:00", AR) }),
        set({ exerciseId: "squat", exerciseName: "Sentadilla", weightKg: 120, reps: 5 }),
        set({ exerciseId: "pullup", exerciseName: "Dominadas", reps: 12 }),
        set({ exerciseId: "plank", exerciseName: "Plancha" }),
      ],
      AR
    );
    expect(prs).toEqual([
      { exerciseId: "squat", exerciseName: "Sentadilla", bestWeightKg: 120, bestReps: 5, date: "2026-10-20" },
      { exerciseId: "bench", exerciseName: "Press de banca", bestWeightKg: 90, bestReps: 5, date: "2026-10-28" },
      { exerciseId: "pullup", exerciseName: "Dominadas", bestWeightKg: null, bestReps: 12, date: "2026-10-20" },
    ]);
  });

  it("como mucho 10 récords", () => {
    const sets = Array.from({ length: 15 }, (_, i) => set({ exerciseId: `e${i}`, exerciseName: `E${i}`, weightKg: i + 1, reps: 1 }));
    const prs = computePersonalRecords(sets, AR);
    expect(prs).toHaveLength(10);
    expect(prs[0].bestWeightKg).toBe(15);
  });
});

describe("una sola racha (R1)", () => {
  it("la racha es la de semanas cumplidas; la de semanas activas queda solo para la frase", () => {
    // Hace 6..4: activas y perfectas · hace 3: vacía · hace 2..0: activas, solo hace 1 perfecta.
    const s = computeUserStats(
      [
        ...inWeek(week(6), 3),
        ...inWeek(week(5), 3),
        ...inWeek(week(4), 3),
        ...inWeek(week(2), 1),
        ...inWeek(week(1), 3),
        ...inWeek(W0, 1),
      ],
      ctx(3)
    );
    expect(s.activeWeeksStreak).toBe(3);
    expect([s.currentStreakWeeks, s.bestStreakWeeks, s.perfectWeeks]).toEqual([1, 3, 4]);
  });
});

describe("A4: la semana cuenta días desde el corte", () => {
  const double = (date: LocalDate) => [act(date, { time: "08:00" }), act(date, { time: "19:00" })];

  it("dos en un día antes del corte cumplen un objetivo de 2; después, no", () => {
    const s = computeUserStats([...double(week(1)), ...double(W0)], ctx(2, W0));
    expect(s.thisWeek).toMatchObject({ workouts: 2, done: 1, goal: 2, countsDays: true });
    expect(s.currentStreakWeeks).toBe(1); // la ganada antes del corte se conserva
    expect(s.perfectWeeks).toBe(1);
    expect(s.goalProgress.at(-1)).toMatchObject({ done: 1, extra: 0 });
    expect(s.weekly.at(-1)).toMatchObject({ workouts: 2 }); // el gráfico sigue contando entrenamientos
    expect(s.totals.workouts).toBe(4);
  });

  it("sin corte todo queda como hoy", () => {
    const s = computeUserStats([...double(week(1)), ...double(W0)], ctx(2));
    expect(s.thisWeek).toMatchObject({ workouts: 2, done: 2, countsDays: false });
    expect(s.currentStreakWeeks).toBe(2);
  });
});

describe("R7: cada semana con su objetivo", () => {
  it("subir el objetivo esta semana no rompe las anteriores", () => {
    const goals = [{ effectiveFrom: "1970-01-05", goal: 2 }, { effectiveFrom: W0, goal: 4 }];
    const s = computeUserStats([...inWeek(week(2), 2), ...inWeek(week(1), 2), ...inWeek(W0, 2)], { ...ctx(), goals });
    expect(s.currentStreakWeeks).toBe(2);
    expect(s.thisWeek.goal).toBe(4);
    expect(s.goalProgress.map((w) => w.goal)).toEqual([2, 2, 4]);
  });
});

describe("goalProgress (puntos del objetivo)", () => {
  it("tope en el objetivo por semana, lo que sobra va a extra y la actual queda marcada", () => {
    const s = computeUserStats([...inWeek(week(2), 5), ...inWeek(week(1), 1), ...inWeek(W0, 2)], { ...ctx(3), range: "4w" });
    expect(s.goalProgress).toEqual([
      { weekKey: week(2), goal: 3, done: 3, extra: 2, days: 5, current: false },
      { weekKey: week(1), goal: 3, done: 1, extra: 0, days: 1, current: false },
      { weekKey: W0, goal: 3, done: 2, extra: 0, days: 2, current: true },
    ]);
  });

  it("`days` son días distintos también antes del corte, y no cambia si la semana está cumplida", () => {
    const double = [act(week(1)), act(week(1), { time: "20:00" }), act(addDays(week(1), 2))];
    expect(computeUserStats(double, ctx(3)).goalProgress[0]).toMatchObject({ done: 3, extra: 0, days: 2 });
    expect(computeUserStats(double, ctx(3, week(1))).goalProgress[0]).toMatchObject({ done: 2, extra: 0, days: 2 });
  });

  it("el día es el de la persona: el domingo a las 23:59 es de esa semana y el lunes a las 00:00, de la otra", () => {
    const s = computeUserStats([act(addDays(W0, -1), { time: "23:59" }), act(W0, { time: "00:00" })], ctx(3));
    expect(s.goalProgress.map((w) => [w.weekKey, w.days])).toEqual([[week(1), 1], [W0, 1]]);
  });

  it("no cuenta semanas anteriores al primer entrenamiento, ni fuera del rango", () => {
    const s = computeUserStats([...inWeek(week(20), 1), ...inWeek(week(1), 2)], { ...ctx(2), range: "4w" });
    expect(s.goalProgress.map((w) => w.weekKey)).toEqual([week(3), week(2), week(1), W0]);
    const all = computeUserStats([...inWeek(week(20), 1), ...inWeek(week(1), 2)], { ...ctx(2), range: "all" });
    expect(all.goalProgress).toHaveLength(21);
    expect(all.goalProgress[0]).toMatchObject({ weekKey: week(20), done: 1 });
  });

  it("sin entrenamientos no hay puntos", () => {
    expect(computeUserStats([], ctx()).goalProgress).toEqual([]);
  });
});

describe("minutos por día de la semana y por horario (del rango, zona del usuario)", () => {
  it("suma minutos por día del rango e ignora lo anterior", () => {
    const s = computeUserStats(
      [
        act(W0, { durationMinutes: 30 }), // lunes
        act(addDays(W0, 1), { durationMinutes: 60 }), // martes
        act(week(1), { durationMinutes: 45 }), // lunes anterior
        act(week(10), { durationMinutes: 90 }), // fuera de 4 semanas
      ],
      { ...ctx(), range: "4w" }
    );
    expect(s.byWeekdayInRange[0]).toEqual({ workouts: 2, minutes: 75 });
    expect(s.byWeekdayInRange[1]).toEqual({ workouts: 1, minutes: 60 });
    expect(s.byWeekdayInRange.slice(2).every((d) => d.workouts === 0)).toBe(true);
  });

  it("franjas por hora local de inicio: 05:59 madrugada, 06:00 mañana, 12:00 tarde, 18:00 y 23:59 noche", () => {
    const s = computeUserStats(
      [
        act(W0, { time: "05:59", durationMinutes: 10 }),
        act(W0, { time: "06:00", durationMinutes: 20 }),
        act(W0, { time: "12:00", durationMinutes: 30 }),
        act(W0, { time: "18:00", durationMinutes: 40 }),
        act(W0, { time: "23:59", durationMinutes: 50 }),
      ],
      ctx()
    );
    expect(s.byDaypart).toEqual([
      { key: "morning", workouts: 1, minutes: 20 },
      { key: "afternoon", workouts: 1, minutes: 30 },
      { key: "night", workouts: 2, minutes: 90 },
      { key: "late", workouts: 1, minutes: 10 },
    ]);
  });

  it("la franja usa la zona del usuario, no UTC", () => {
    // 07:00 en Buenos Aires = 10:00 UTC: tiene que ser "mañana" igual.
    const s = computeUserStats([act(W0, { time: "07:00" })], ctx());
    expect(s.byDaypart.find((d) => d.key === "morning")?.workouts).toBe(1);
  });
});

describe("computeMuscleMinutes", () => {
  const muscles = new Map<string, MuscleRef[]>([
    [
      "bench",
      [
        { muscleId: "pec", name: "Pectoral", groupKey: "chest", percentage: 70 },
        { muscleId: "tri", name: "Tríceps", groupKey: "arms", percentage: 30 },
      ],
    ],
    ["squat", [{ muscleId: "quad", name: "Cuádriceps", groupKey: "legs", percentage: 100 }]],
  ]);

  it("reparte la duración entre ejercicios por series y entre músculos por porcentaje", () => {
    // 60 min: banca 4 series (40 min → 28 pecho, 12 tríceps), sentadilla 2 series (20 min).
    const r = computeMuscleMinutes(
      [{ activityId: "a", durationMinutes: 60, exercises: [{ exerciseId: "bench", sets: 4 }, { exerciseId: "squat", sets: 2 }] }],
      muscles
    );
    expect(r.groups).toEqual([
      { groupKey: "chest", minutes: 28 },
      { groupKey: "legs", minutes: 20 },
      { groupKey: "arms", minutes: 12 },
    ]);
    expect(r.muscles.map((m) => [m.name, m.minutes, m.workouts])).toEqual([
      ["Pectoral", 28, 1],
      ["Cuádriceps", 20, 1],
      ["Tríceps", 12, 1],
    ]);
  });

  it("cuenta en cuántos entrenamientos aparece cada músculo (una vez por entrenamiento)", () => {
    const r = computeMuscleMinutes(
      [
        { activityId: "a", durationMinutes: 30, exercises: [{ exerciseId: "bench", sets: 3 }] },
        { activityId: "b", durationMinutes: 30, exercises: [{ exerciseId: "bench", sets: 3 }, { exerciseId: "squat", sets: 3 }] },
      ],
      muscles
    );
    expect(r.muscles.find((m) => m.muscleId === "pec")).toMatchObject({ minutes: 32, workouts: 2 });
    expect(r.muscles.find((m) => m.muscleId === "quad")).toMatchObject({ minutes: 15, workouts: 1 });
  });

  it("sin series con músculos (correr) no suma; ejercicios sin músculos no se llevan tiempo", () => {
    const r = computeMuscleMinutes(
      [
        { activityId: "run", durationMinutes: 45, exercises: [] },
        { activityId: "a", durationMinutes: 40, exercises: [{ exerciseId: "squat", sets: 2 }, { exerciseId: "mystery", sets: 2 }] },
      ],
      muscles
    );
    expect(r.groups).toEqual([{ groupKey: "legs", minutes: 40 }]);
  });
});

describe("la semana del registro solo cuenta si se cumplió", () => {
  const signedUp = (n: number) => ({ ...ctx(3), signupWeek: week(n) });

  it("sin cumplir: queda marcada, y sus entrenamientos siguen en todo lo demás", () => {
    const s = computeUserStats([...inWeek(week(1), 2), ...inWeek(W0, 1)], signedUp(1));
    expect(s.goalProgress).toEqual([
      { weekKey: week(1), goal: 3, done: 2, extra: 0, days: 2, current: false, skipped: true },
      { weekKey: W0, goal: 3, done: 1, extra: 0, days: 1, current: true },
    ]);
    expect(s.totals.workouts).toBe(3);
    expect(s.weekly.at(-2)).toMatchObject({ workouts: 2 });
  });

  it("cumplida, en curso, o de otra semana: como cualquiera", () => {
    const skipped = (activities: StatsActivity[], n: number) => computeUserStats(activities, signedUp(n)).goalProgress.filter((w) => w.skipped);
    expect(skipped([...inWeek(week(1), 3), ...inWeek(W0, 1)], 1)).toEqual([]);
    expect(skipped(inWeek(W0, 1), 0)).toEqual([]);
    expect(skipped([...inWeek(week(1), 1), ...inWeek(W0, 1)], 2)).toEqual([]);
    expect(computeUserStats([...inWeek(week(1), 3), ...inWeek(W0, 3)], signedUp(1))).toMatchObject({ currentStreakWeeks: 2, perfectWeeks: 2 });
  });

  it("no infla ni corta las semanas seguidas entrenando", () => {
    const active = (activities: StatsActivity[], n: number) => computeUserStats(activities, signedUp(n)).activeWeeksStreak;
    expect(active([...inWeek(week(1), 1), ...inWeek(W0, 1)], 1)).toBe(1);
    expect(active([...inWeek(week(2), 1), ...inWeek(week(1), 1), ...inWeek(W0, 1)], 2)).toBe(2);
    expect(active([...inWeek(week(2), 3), ...inWeek(week(1), 1), ...inWeek(W0, 1)], 2)).toBe(3); // cumplida: cuenta
    // Con entrenamientos cargados de antes del registro, la semana salteada no los separa.
    expect(active([...inWeek(week(2), 1), ...inWeek(week(1), 1), ...inWeek(W0, 1)], 1)).toBe(2);
    expect(active([...inWeek(week(2), 1), ...inWeek(W0, 1)], 1)).toBe(2);
  });
});

describe("el año en curso y entre dos fechas", () => {
  const goalWeeks = (s: ReturnType<typeof computeUserStats>) => s.goalProgress.map((w) => [w.weekKey, w.done, w.extra]);
  const total = (s: ReturnType<typeof computeUserStats>) => s.weekly.reduce((n, w) => n + w.workouts, 0);
  // Octubre de 2026: lunes 5, 12, 19 y 26. Tres días por semana, lunes a miércoles.
  const october = [5, 12, 19, 26].flatMap((d) => inWeek(`2026-10-${String(d).padStart(2, "0")}`, 3));

  it("un solo día: los totales son de ese día y la semana se juzga entera", () => {
    const s = computeUserStats(october, { ...ctx(3), range: { from: "2026-10-13", to: "2026-10-13" } });
    expect(s.range).toEqual({ start: "2026-10-12", weeks: 1, from: "2026-10-13", to: "2026-10-13" });
    expect(s.weekly).toEqual([{ weekKey: "2026-10-12", workouts: 1, minutes: 45 }]);
    expect(goalWeeks(s)).toEqual([["2026-10-12", 3, 0]]);
    expect(s.byCategory).toMatchObject([{ workouts: 1 }]);
    expect(s.byWeekdayInRange.map((d) => d.workouts)).toEqual([0, 1, 0, 0, 0, 0, 0]);
    expect(s.byDaypart.reduce((n, d) => n + d.workouts, 0)).toBe(1);
  });

  it("empieza y termina a mitad de semana: no suma los días de afuera, y cuenta las semanas que toca", () => {
    const s = computeUserStats(october, { ...ctx(3), range: { from: "2026-10-07", to: "2026-10-20" } });
    expect(s.weekly.map((w) => w.workouts)).toEqual([1, 3, 2]);
    expect(goalWeeks(s)).toEqual([["2026-10-05", 3, 0], ["2026-10-12", 3, 0], ["2026-10-19", 3, 0]]);
    expect(s.goalProgress.some((w) => w.current)).toBe(false);
  });

  it("una semana del período que no se cumplió cuenta como no cumplida", () => {
    const s = computeUserStats([...inWeek("2026-10-05", 3), ...inWeek("2026-10-12", 1)], { ...ctx(3), range: { from: "2026-10-05", to: "2026-10-18" } });
    expect(goalWeeks(s)).toEqual([["2026-10-05", 3, 0], ["2026-10-12", 1, 0]]);
  });

  it("hasta hoy: la semana en curso es la en curso", () => {
    const s = computeUserStats([...october, ...inWeek(W0, 2)], { ...ctx(3), range: { from: "2026-10-26", to: "2026-11-04" } });
    expect(s.goalProgress.map((w) => w.current)).toEqual([false, true]);
    expect(total(s)).toBe(5);
  });

  it("enorme: arranca en la semana del primer entrenamiento, sin semanas vacías adelante", () => {
    const s = computeUserStats(october, { ...ctx(3), range: { from: "1900-01-01", to: "2026-11-04" } });
    expect(s.range).toEqual({ start: "2026-10-05", weeks: 5, from: "2026-10-05", to: "2026-11-04" });
    expect(total(s)).toBe(12);
  });

  it("todo antes del primer entrenamiento: vacío, sin romperse", () => {
    const s = computeUserStats(october, { ...ctx(3), range: { from: "1900-01-01", to: "2020-01-01" } });
    expect(s.goalProgress).toEqual([]);
    expect(total(s)).toBe(0);
    expect(s.range.weeks).toBe(1);
    expect(computeUserStats([], { ...ctx(3), range: { from: "2026-01-01", to: "2026-02-01" } }).goalProgress).toEqual([]);
  });

  it("la racha y los totales de siempre no cambian con el período", () => {
    const all = computeUserStats(october, { ...ctx(3), range: "all" });
    const day = computeUserStats(october, { ...ctx(3), range: { from: "2026-10-13", to: "2026-10-13" } });
    for (const key of ["totals", "currentStreakWeeks", "bestStreakWeeks", "perfectWeeks", "thisWeek"] as const) expect(day[key]).toEqual(all[key]);
  });

  it("año recién empezado: desde el 1 de enero, aunque caiga a mitad de semana", () => {
    // Sábado 2/1/2027. La semana es la del lunes 28/12.
    const now = zonedToUtc("2027-01-02", "12:00", AR);
    const s = computeUserStats([...inWeek("2026-12-28", 2), act("2027-01-01"), ...inWeek("2026-12-07", 3)], { ...ctx(3), now, range: "this-year" });
    expect(s.range).toEqual({ start: "2026-12-28", weeks: 1, from: "2027-01-01", to: "2027-01-02" });
    expect(total(s)).toBe(1);
    expect(s.goalProgress).toMatchObject([{ weekKey: "2026-12-28", done: 3, current: true }]);
  });

  it("el año cambia en la zona de la persona", () => {
    // 31/12 a las 22:00 en Buenos Aires: ya es 2027 en UTC.
    const s = computeUserStats(october, { ...ctx(3), now: zonedToUtc("2026-12-31", "22:00", AR), range: "this-year" });
    expect(s.range).toMatchObject({ to: "2026-12-31" });
    expect(total(s)).toBe(12);
  });
});
