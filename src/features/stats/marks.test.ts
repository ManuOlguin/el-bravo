import { describe, expect, it } from "vitest";
import { computeMarks, exerciseSamples, improved, isSingle, markGain, marksTrend, type ExerciseSet, type MarkSample } from "./marks";

const TZ = "America/Argentina/Buenos_Aires";
const at = (date: string) => new Date(`${date}T15:00:00Z`);
const bench = (date: string, value: number): MarkSample => ({ key: "exercise:bench", name: "Press de Banca", unit: "kg", value, startedAt: at(date) });
const run = (date: string, value: number): MarkSample => ({ key: "category:running", name: "Running", unit: "min", value, startedAt: at(date) });

it("va de lo mejor del primer día a lo mejor de todos", () => {
  const [m] = computeMarks([bench("2026-09-07", 55), bench("2026-09-07", 60), bench("2026-12-21", 70), bench("2026-11-02", 72.5)], TZ);
  expect(m).toMatchObject({ from: 60, to: 72.5, since: "2026-09-07", date: "2026-11-02" });
  expect(m.steps.map((s) => s.value)).toEqual([60, 72.5, 70]);
  expect(markGain(m)).toBe(12.5);
});

it("lo que hiciste un solo día queda como marca sin progreso, después de las que se repiten", () => {
  const marks = computeMarks([bench("2026-12-12", 60), bench("2026-12-12", 62.5), run("2026-09-08", 30), run("2026-10-08", 30)], TZ);
  expect(marks.map((m) => [m.name, isSingle(m)])).toEqual([["Running", false], ["Press de Banca", true]]);
  expect(marks[1]).toMatchObject({ from: 62.5, to: 62.5, date: "2026-12-12" });
});

it("las de un solo día van de la más nueva a la más vieja y no mueven la tendencia", () => {
  const marks = computeMarks([bench("2026-09-07", 60), run("2026-10-08", 45)], TZ);
  expect(marks.map((m) => m.name)).toEqual(["Running", "Press de Banca"]);
  expect(marksTrend(marks)).toBe("none");
  expect(improved(marks)).toEqual([]);
});

it("improved deja solo las que subieron", () => {
  const marks = computeMarks([bench("2026-09-07", 60), bench("2026-10-07", 66), run("2026-09-08", 30), run("2026-10-08", 30)], TZ);
  expect(improved(marks).map((m) => m.name)).toEqual(["Press de Banca"]);
});

describe("exerciseSamples", () => {
  const set = (exerciseId: string, weightKg: number | null, reps: number | null, date: string): ExerciseSet => ({ exerciseId, name: exerciseId, weightKg, reps, startedAt: at(date) });

  it("sin peso nunca, van repeticiones: lo mejor de cada día", () => {
    const [m] = computeMarks(exerciseSamples([set("dominadas", null, 5, "2026-09-07"), set("dominadas", 0, 8, "2026-09-07"), set("dominadas", null, 12, "2026-10-07")]), TZ);
    expect(m).toMatchObject({ unit: "reps", from: 8, to: 12 });
    expect(marksTrend([m])).toBe("reps");
  });

  it("con una sola serie con peso, todo el ejercicio va en kilos", () => {
    const samples = exerciseSamples([set("dominadas", null, 12, "2026-09-07"), set("dominadas", 10, 5, "2026-10-07"), set("flexiones", null, 20, "2026-10-07")]);
    expect(samples.map((s) => [s.name, s.unit, s.value])).toEqual([["dominadas", "kg", 10], ["flexiones", "reps", 20]]);
  });

  it("sin peso ni repeticiones no hay marca", () => expect(exerciseSamples([set("plancha", null, null, "2026-10-07")])).toEqual([]));
});

it("ignora valores en cero y ordena por lo que más subió en proporción", () => {
  const marks = computeMarks([bench("2026-09-07", 60), bench("2026-10-07", 66), run("2026-09-08", 30), run("2026-10-08", 45), run("2026-10-09", 0)], TZ);
  expect(marks.map((m) => m.name)).toEqual(["Running", "Press de Banca"]);
});

it("marksTrend", () => {
  expect(marksTrend([])).toBe("none");
  expect(marksTrend(computeMarks([bench("2026-09-07", 60), bench("2026-10-07", 60)], TZ))).toBe("same");
  expect(marksTrend(computeMarks([bench("2026-09-07", 60), bench("2026-10-07", 65)], TZ))).toBe("lifting");
  expect(marksTrend(computeMarks([run("2026-09-07", 30), run("2026-10-07", 40)], TZ))).toBe("running");
});
