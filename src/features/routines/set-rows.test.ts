import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SetKind } from "@/src/features/workout/state";

vi.mock("server-only", () => ({}));

import { ROW_ALT, ROW_TONE } from "@/src/features/workout/set-row-style";
import { RoutineSetRows } from "./RoutineSetRows";
import { setTable, type TableSet } from "./set-rows";

const set = (o: Partial<TableSet> = {}): TableSet => ({ id: "s1", kind: "normal", targetReps: 8, targetDurationSeconds: null, targetWeightKg: 72.5, restSeconds: null, targetDrops: [], ...o });
const table = (sets: TableSet[], restSeconds: number | null = 90, measureType: "reps" | "duration" = "reps") => setTable({ restSeconds, exercise: { measureType }, sets });
const row = (o: Partial<TableSet>) => table([set(o)]).rows[0];

describe("una fila por serie", () => {
  it("cada forma de serie, en sus columnas", () => {
    expect(row({})).toMatchObject({ kilos: "72,5", amount: "8", drops: [] });
    expect(row({ targetWeightKg: null })).toMatchObject({ kilos: null, amount: "8" });
    expect(row({ targetWeightKg: 0 })).toMatchObject({ kilos: null, amount: "8" });
    expect(row({ targetReps: null })).toMatchObject({ kilos: "72,5", amount: null });
    expect(row({ targetReps: null, targetWeightKg: null })).toMatchObject({ kilos: null, amount: null });
    expect(row({ targetReps: null, targetDurationSeconds: 45, targetWeightKg: 20 })).toMatchObject({ kilos: "20", amount: "45 s" });
  });
  it("con reps y tiempo a la vez valen las reps", () => expect(row({ targetDurationSeconds: 45 }).amount).toBe("8"));
  it("cada bajada de un drop set va en su renglón", () => {
    const targetDrops = [{ reps: 6, durationSeconds: null, weightKg: 60 }, { reps: null, durationSeconds: null, weightKg: null }];
    expect(row({ kind: "drop", targetDrops })).toMatchObject({ label: "D", name: "Drop set", kilos: "72,5", amount: "8", drops: [{ kilos: "60", amount: "6" }, { kilos: null, amount: null }] });
  });
  it("por tiempo: la columna se llama Tiempo, y pasado el minuto no repite «min»", () => {
    const t = (s: number | null) => set({ targetReps: null, targetDurationSeconds: s, targetWeightKg: null });
    expect(table([t(45), t(90), t(120), t(null)], 90, "duration")).toMatchObject({ amountLabel: "Tiempo", rows: [{ amount: "45 s" }, { amount: "1:30" }, { amount: "2 min" }, { amount: null }] });
    expect(table([t(null)], 90, "duration").amountLabel).toBe("Tiempo");
    expect(table([t(null)]).amountLabel).toBe("Reps");
  });
  it("si se mezclan reps y tiempo, el tiempo lleva su unidad", () => {
    expect(table([set(), set({ targetReps: null, targetDurationSeconds: 90 })])).toMatchObject({ amountLabel: "Reps", rows: [{ amount: "8" }, { amount: "1:30 min" }] });
    // El tiempo solo en una bajada también cuenta.
    expect(table([set({ kind: "drop", targetReps: null, targetDurationSeconds: 90, targetDrops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] })])).toMatchObject({ amountLabel: "Reps", rows: [{ amount: "1:30 min", drops: [{ amount: "6" }] }] });
  });
});

describe("cómo se llama cada serie", () => {
  const kinds = (...k: SetKind[]) => table(k.map((kind) => set({ kind }))).rows;
  it("a la vista, como en vivo; donde no se ve la letra, con su nombre", () => {
    const rows = kinds("warmup", "approach", "normal", "normal", "drop", "failure");
    expect(rows.map((r) => r.label)).toEqual(["W", "A", "1", "2", "D", "F"]);
    expect(rows.map((r) => r.name)).toEqual(["Calentamiento", "Aproximación", "Serie 1", "Serie 2", "Drop set", "Al fallo"]);
  });
  it("dicha en una frase, sin que dos se llamen igual", () => {
    expect(kinds("warmup", "normal", "drop", "failure", "approach").map((r) => r.spoken)).toEqual(["del calentamiento", "de la serie 1", "del drop set", "de la serie al fallo", "de la aproximación"]);
    expect(kinds("warmup", "warmup", "normal").map((r) => r.spoken)).toEqual(["del calentamiento 1", "del calentamiento 2", "de la serie 1"]);
  });
});

describe("fondo de cada fila", () => {
  const tones = (...k: SetKind[]) => table(k.map((kind) => set({ kind }))).rows.map((r) => `${r.kind}${r.alt ? " alt" : ""}`);
  it("las normales seguidas alternan", () => {
    expect(tones("warmup", "normal", "normal", "normal", "normal")).toEqual(["warmup", "normal", "normal alt", "normal", "normal alt"]);
  });
  it("las especiales, no: un solo tono por tipo", () => {
    expect(tones("warmup", "warmup", "approach", "approach", "drop", "drop", "failure", "failure")).toEqual(["warmup", "warmup", "approach", "approach", "drop", "drop", "failure", "failure"]);
  });
  it("después de una especial, las normales arrancan de nuevo", () => {
    expect(tones("normal", "drop", "normal", "normal")).toEqual(["normal", "drop", "normal", "normal alt"]);
  });
});

describe("descanso", () => {
  it("el mismo en todas: sin columna", () => {
    expect(table([set(), set({ restSeconds: 90 })])).toMatchObject({ hasRest: false, rows: [{ rest: null }, { rest: null }] });
  });
  it("si varía, cada fila dice el suyo, también el que sale del ejercicio y el de por defecto", () => {
    expect(table([set({ restSeconds: 45 }), set(), set({ restSeconds: 0 })])).toMatchObject({ hasRest: true, rows: [{ rest: "0:45" }, { rest: "1:30" }, { rest: "Sin" }] });
    expect(table([set({ restSeconds: 180 }), set()], null).rows.map((r) => r.rest)).toEqual(["3:00", "1:30"]);
  });
});

describe("RoutineSetRows", () => {
  const exercise = { restSeconds: 90, exercise: { name: "Press de Banca", measureType: "reps" as const }, sets: [set({ kind: "warmup" }), set({ id: "s2" }), set({ id: undefined })] };
  const buttons = (canSeeHistory: boolean) => [...html(h(RoutineSetRows, { exercise, canSeeHistory })).matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
  it("historial por fila: solo de lo propio y de una serie guardada", () => {
    expect(buttons(true)).toEqual(["Historial del calentamiento de Press de Banca", "Historial de la serie 1 de Press de Banca"]);
    expect(buttons(false)).toEqual([]);
  });
  it("el lector oye el nombre, no la letra", () => {
    const out = html(h(RoutineSetRows, { exercise, canSeeHistory: false }));
    expect(out).toMatch(/aria-hidden="true"[^>]*>W</);
    expect(out).toMatch(/class="sr-only">Calentamiento, </);
    expect(out).toMatch(/class="sr-only">Serie 1, </);
  });
  it("se lee sobre cualquier fondo (AA)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const token = (name: string) => [1, 3, 5].map((i) => parseInt(css.match(new RegExp(`--color-${name}: #([0-9a-f]{6});`))![1].slice(i - 1, i + 1), 16));
    const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    // `surface-2`: la tarjeta del ejercicio que toca, en vivo.
    for (const [card, cls] of ["surface-1", "surface-2"].flatMap((c) => [...Object.values(ROW_TONE), ROW_ALT].map((t) => [c, t]))) {
      const [, name, pct] = /^bg-([a-z-]+)\/(\d+)$/.exec(cls)!;
      const back = token(card).map((v, i) => v + ((token(name)[i] - v) * Number(pct)) / 100);
      // `fg-muted`: el texto más tenue de la fila ("Bajada 1") y el ícono.
      expect((lum(token("fg-muted")) + 0.05) / (lum(back) + 0.05), `${cls} en ${card}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("sin leyendas", () => expect(html(h(RoutineSetRows, { exercise, canSeeHistory: true }))).not.toMatch(/Tocá|W:|entrar en calor/));
});
