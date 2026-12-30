import { describe, expect, it } from "vitest";
import { addDays } from "@/src/lib/time";
import { weekView } from "./week";

const MON = "2026-11-02";
const SUN = addDays(MON, 6);
const week = (...counts: number[]) => Array.from({ length: 7 }, (_, i) => ({ date: addDays(MON, i), count: counts[i] ?? 0 }));
const base = { today: SUN, goal: 3, streak: 13, activeWeeks: 13, totalWorkouts: 40, pointsToday: 0 };
/** Como lo llama la página: el número ya viene contado. */
const view = (counts: number[], over: Partial<typeof base> = {}) => {
  const days = week(...counts);
  return weekView({ ...base, days, done: days.filter((d) => d.count > 0).length, ...over });
};

describe("weekView", () => {
  it("tres entrenamientos el mismo día son un día", () => {
    expect(view([3], { today: MON })).toMatchObject({ done: 1, state: "on-track", title: "Te faltan 2 días", detail: "1 de 3 días. Hoy, tres veces." });
  });
  it("muestra el número que recibe, sin volver a contarlo", () => {
    expect(weekView({ ...base, days: week(1, 1), done: 3 })).toMatchObject({ done: 3, state: "met", detail: "3 de 3 días" });
  });
  it("falta uno: hoy es el último día, o todavía quedan", () => {
    expect(view([1, 0, 1])).toMatchObject({ title: "Falta un día, y es hoy", detail: "2 de 3 días", streak: 13 });
    expect(view([1, 0, 1], { today: addDays(MON, 3) }).title).toBe("Te falta un día");
  });
  it("cumplida, con los puntos de hoy si los hay", () => {
    const counts = [1, 0, 1, 0, 0, 0, 1];
    expect(view(counts, { pointsToday: 58 })).toMatchObject({ state: "met", title: "Semana cumplida", detail: "3 de 3 días, +58 puntos hoy" });
    expect(view(counts).detail).toBe("3 de 3 días");
  });
  it("no llega: hoy no cuenta si ya entrenó", () => {
    expect(view([1])).toMatchObject({ title: "Esta semana no llegás", detail: "1 de 3 días. Igual suman." });
    expect(view([1, 0, 0, 0, 0, 0, 1]).title).toBe("Esta semana no llegás");
  });
  it("sin entrenar: cuenta nueva o semana recién empezada", () => {
    expect(view([], { today: MON })).toMatchObject({ state: "empty", title: "Arrancá la semana con todo", detail: "0 de 3 días" });
    const fresh = { streak: 0, activeWeeks: 0, totalWorkouts: 0 };
    expect(view([], { ...fresh, today: MON })).toMatchObject({ title: "Con 3 días cumplís la semana", streak: null });
    expect(view([], fresh)).toMatchObject({ title: "Con 3 días cumplís la semana", detail: "0 de 3 días" }); // domingo
    expect(view([], { today: MON, goal: 1, totalWorkouts: 0 }).title).toBe("Con 1 día cumplís la semana");
  });
  it("racha en cero pero entrena todas las semanas", () => {
    expect(view([1, 0, 1], { streak: 0, activeWeeks: 6 })).toMatchObject({ state: "broken", streak: null, detail: "2 de 3 días. Venís entrenando hace 6 semanas sin parar." });
  });
  it("una sola semana entrenando todavía no es \"sin parar\"", () => {
    expect(view([1, 0, 1], { streak: 0, activeWeeks: 1 })).toMatchObject({ state: "on-track", detail: "2 de 3 días" });
    expect(view([1, 0, 1], { streak: 0, activeWeeks: 2 }).detail).toContain("hace 2 semanas sin parar");
  });
  it("doble turno, con los días de la pieza", () => {
    const v = view([2, 0, 1], { today: addDays(MON, 2) });
    expect(v.detail).toBe("2 de 3 días. El lunes, dos veces.");
    expect(v.days[0]).toEqual({ letter: "L", name: "Lunes", state: "trained", count: 2 });
  });
});
