import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addWeeks } from "@/src/lib/time";
import { ConsistencyModule } from "./ConsistencyModule";
import type { GoalWeek } from "./weeks";

const NOW = "2026-12-28";
/** Una semana por número, la última en curso. */
const weeks = (counts: number[], goals: number | number[] = 3): GoalWeek[] =>
  counts.map((n, i) => {
    const goal = typeof goals === "number" ? goals : goals[i];
    return { weekKey: addWeeks(NOW, i - counts.length + 1), goal, done: Math.min(n, goal), extra: Math.max(0, n - goal), days: n, current: i === counts.length - 1 };
  });
const render = (w: GoalWeek[], streak = 0, best = 0, goal = 3) => html(h(ConsistencyModule, { all: { goalProgress: w, currentStreakWeeks: streak, bestStreakWeeks: best }, weeks: w, count: w.length < 12 ? 12 : w.length, goal }));
/** El dibujo de 12 semanas; el de 6 es para letra grande. */
const many = (out: string) => out.split('data-weeks="many"')[1].split('data-weeks="few"')[0];
const count = (out: string, part: string) => out.split(part).length - 1;
const FLOR = weeks([2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 1]);

describe("¿Venís cumpliendo?", () => {
  it("la racha, si es la mejor y nada más de texto arriba", () => {
    const out = render(FLOR, 7, 7);
    expect(out).toContain("semanas seguidas");
    expect(out).toContain("Es tu mejor racha.");
    expect(out).toContain("tu objetivo: 3 días");
    expect(render(FLOR, 7, 9)).not.toContain("mejor");
    for (const gone of ["Ver el año", "Te falta", "semanas cumplidas", "Compartir", "Cada columna", "Venís entrenando"]) expect(out).not.toContain(gone);
    expect(out).not.toContain("<button");
  });

  it("un cuadradito por día: cumplidas llenas, sin cumplir huecas, y el hueco de lo que falta", () => {
    const out = many(render(FLOR, 7, 7));
    expect(count(out, 'class="stats-day" data-state="met"')).toBe(4 * 3 + 3 * 4);
    expect(count(out, 'class="stats-day" data-state="partial"')).toBe(4 * 2);
    expect(count(out, 'class="stats-day" data-state="current"')).toBe(1);
    expect(count(out, 'class="stats-day" data-state="missing"')).toBe(2);
  });

  it("debajo va el lunes de cada semana, con el mes cuando cambia", () => {
    const out = many(render(FLOR, 7, 7));
    const text = (cls: string) => [...out.matchAll(new RegExp(`class="${cls}"[^>]*>([^<]*)<`, "g"))].map((m) => m[1]);
    expect(text("stats-date")).toEqual(["12", "19", "26", "2", "9", "16", "23", "30", "7", "14", "21", "28"]);
    expect(text("stats-month").filter(Boolean)).toEqual(["oct", "nov", "dic"]);
    expect(out).toContain('class="stats-date" data-now="true">28<');
  });

  it("sin racha, el número grande es lo que va de esta semana", () => {
    expect(render(weeks([0, 1]))).toMatch(/>1<span[^>]*>de 3<\/span>/);
    expect(render(weeks([0, 1]))).toContain("días esta semana");
  });

  it("persona nueva: dos semanas y diez lugares vacíos, sin fecha", () => {
    const out = many(render(weeks([2, 1])));
    expect(count(out, 'data-state="future"')).toBe(10);
    expect(count(out, 'class="stats-date"')).toBe(2);
  });

  it("una semana de 0 deja su raya y su fecha", () => {
    expect(count(many(render(weeks([1, 0, 0]))), 'class="stats-flat" data-state="none"')).toBe(1);
  });

  it("la semana del registro sin cumplir: sus días, sin marca de fallada", () => {
    const w = weeks([2, 3, 1]);
    w[0].skipped = true;
    const out = render(w);
    expect(count(many(out), 'data-state="partial"')).toBe(0);
    expect(count(many(out), 'class="stats-day" data-state="current"')).toBe(2 + 1);
    expect(out).toContain("Semana del 14 de diciembre: 2 días entrenados, objetivo 3 días, no cuenta.");
    expect(count(many(render([{ ...weeks([0, 1])[0], skipped: true }, weeks([0, 1])[1]])), 'data-state="none"')).toBe(0);
  });

  it("si nunca entrenó no hay dibujo, y no se rompe", () => {
    const out = render([]);
    expect(out).toContain(">0<");
    expect(out).not.toContain("stats-day");
  });

  it("el lector de pantalla escucha cada semana una sola vez", () => {
    const out = render(weeks([2, 0, 3, 7, 1], [2, 3, 3, 3, 3]), 2, 2);
    const items = [...out.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]);
    expect(items).toEqual([
      "Semana del 30 de noviembre: 2 días entrenados, objetivo 2 días, cumplida.",
      "Semana del 7 de diciembre: 0 días entrenados, objetivo 3 días, sin cumplir.",
      "Semana del 14 de diciembre: 3 días entrenados, objetivo 3 días, cumplida.",
      "Semana del 21 de diciembre: 7 días entrenados, objetivo 3 días, cumplida.",
      "Semana del 28 de diciembre: 1 día entrenado, objetivo 3 días, en curso.",
    ]);
  });
});

describe("con un período elegido", () => {
  const all = { goalProgress: FLOR, currentStreakWeeks: 7, bestStreakWeeks: 7 };
  const of = (w: GoalWeek[], count: number, past = false) => html(h(ConsistencyModule, { all, weeks: w, count, past, goal: 3 }));

  it("dibuja solo esas semanas, sin rellenar hasta 12", () => {
    const out = many(of(FLOR.slice(-4), 4));
    expect(count(out, 'class="stats-date"')).toBe(4);
    expect(count(out, 'data-state="future"')).toBe(0);
    expect(of(FLOR.slice(-4), 4)).toContain("semanas seguidas");
  });

  it("si ya terminó, el número grande son sus semanas cumplidas y no la racha de hoy", () => {
    const out = of(FLOR.slice(6, 10), 4, true); // 2, 2, 3, 3
    expect(out).toMatch(/>2<span[^>]*>de 4<\/span>/);
    expect(out).toContain("semanas cumplidas");
    for (const gone of ["seguidas", "mejor racha", "esta semana"]) expect(out).not.toContain(gone);
    expect(count(many(out), 'data-state="future"')).toBe(0);
  });

  it("la línea y su cartel son del objetivo de entonces", () => {
    expect(of(weeks([2, 2, 1], [2, 2, 4]).slice(0, 2), 2, true)).toContain("tu objetivo: 2 días");
  });

  it("sin semanas, un cero y nada dibujado", () => {
    const out = of([], 1, true);
    expect(out).toContain(">0<");
    expect(out).not.toContain("tu objetivo");
    expect(out).not.toContain("stats-chart");
  });

  it("con más de 12 semanas dice cuántas se ven", () => {
    expect(many(of(FLOR, 16))).toContain("Las últimas 12 semanas.");
    expect(of(FLOR.slice(-12), 12)).not.toContain("Las últimas");
  });
});
