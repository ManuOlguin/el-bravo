import { describe, expect, it } from "vitest";
import type { ViewRow } from "@/src/server/seasons/visibility";
import { compactPhrase, firstName, maskedPhrase, maskedShortPhrase, outsideOf, rivalsOf, seasonPhrase, type MaskedInput } from "./logic";

/** `rows` va por puesto, como sale de `standingsView`. */
const p = (name: string, points: number | null, hasProfile = true): ViewRow => ({
  userId: name, who: { id: name, name, initials: hasProfile ? name[0] : "" }, hasProfile, state: "active", rank: 1, points, weekDays: 0, weeksMet: [], totalDays: 0, stats: null,
});
const table = [p("Tomi Paz", 530), p("Flor Ruiz", 502), p("Nacho Gil", 490), p("Yo", 380), p("Maca Sosa", 352), p("Lu Vega", 300)];
const gaps = (rows: ViewRow[], me = "Yo") => rivalsOf(rows, me).map((r) => [r.name, r.gap]).sort((a, b) => Number(b[1]) - Number(a[1]));

describe("rivalsOf", () => {
  it("el inmediato de adelante y el de atrás", () => {
    expect(gaps(table)).toEqual([["Nacho", 110], ["Maca", -28]]);
  });
  it("dos empatados y uno adelante", () => {
    expect(gaps([p("Flor", 90), p("Nacho", 80), p("Yo", 80), p("Maca", 80)])).toEqual([["Flor", 10], ["Nacho", 0], ["Maca", 0]]);
  });
  it("último: los dos de adelante", () => {
    expect(gaps([p("Flor", 90), p("Nacho", 80), p("Yo", 10)])).toEqual([["Flor", 80], ["Nacho", 70]]);
  });
  it("yendo primero: los dos que siguen", () => {
    expect(gaps([p("Yo", 90), p("Flor", 80), p("Nacho", 70), p("Maca", 60)])).toEqual([["Flor", -10], ["Nacho", -20]]);
  });
  it("todos en cero: hasta tres empatados", () => {
    expect(gaps([p("Yo", 0), p("Flor", 0), p("Nacho", 0), p("Maca", 0), p("Lu", 0)])).toEqual([["Flor", 0], ["Nacho", 0], ["Maca", 0]]);
  });
  it("sola la persona, sin participar o con los puntos tapados: nadie", () => {
    expect(gaps([p("Yo", 10)])).toEqual([]);
    expect(gaps(table, "zzz")).toEqual([]);
    expect(gaps([p("Flor", null), p("Yo", 10)])).toEqual([]);
  });
  it("una cuenta eliminada se nombra entera", () => {
    expect(gaps([p("Cuenta eliminada", 20, false), p("Yo", 10)])).toEqual([["Cuenta eliminada", 10]]);
  });
});

describe("seasonPhrase / compactPhrase", () => {
  const phrase = (rows: ViewRow[]) => seasonPhrase({ rivals: rivalsOf(rows, "Yo"), alone: rows.length === 1 });
  it("distancias", () => {
    expect(phrase(table)).toBe("Estás a 110 de Nacho.");
    expect(phrase([p("Flor", 90), p("Nacho", 80), p("Yo", 10)])).toBe("Estás a 70 de Nacho y a 80 de Flor.");
  });
  it("primer puesto, empate y tabla de una persona", () => {
    expect(phrase([p("Yo", 90), p("Flor", 80)])).toBe("Vas primero.");
    expect(phrase([p("Nacho", 90), p("Yo", 90), p("Flor", 90)])).toBe("Empatás con Nacho y Flor.");
    expect(phrase([p("Yo", 90)])).toBe("Sos el único en la tabla.");
  });
  it("una línea para las que no son la principal", () => {
    const compact = (rows: ViewRow[]) => compactPhrase(rivalsOf(rows, "Yo"), rows.length === 1);
    expect(compact([p("Juli", 142), p("Yo", 118)])).toBe("A 24 de Juli");
    expect(compact([p("Flor", 90), p("Nacho", 80), p("Yo", 10)])).toBe("A 70 de Nacho"); // el inmediato, no el más lejano
    expect(compact([p("Yo", 118), p("Juli", 20)])).toBe("Vas primero");
    expect(compact([p("Yo", 118), p("Juli", 118)])).toBe("Empatás con Juli");
    expect(compact([p("Yo", 118)])).toBe("Sos el único en la tabla");
  });
});

describe("firstName", () => {
  it("primer nombre o vacío", () => {
    expect(firstName("  Manu  Olguín ")).toBe("Manu");
    expect(firstName(null)).toBe("");
  });
});

describe("outsideOf", () => {
  it("quien compite no lleva nada; los demás, el motivo", () => {
    const at = new Date();
    expect(outsideOf({ leftAt: null, disqualifiedAt: null }, true)).toBeNull();
    expect(outsideOf({ leftAt: null, disqualifiedAt: at }, true)).toBe("disqualified");
    expect(outsideOf({ leftAt: at, disqualifiedAt: at }, false)).toBe("disqualified"); // nunca llegó a tener fila
    expect(outsideOf({ leftAt: at, disqualifiedAt: null }, true)).toBe("left");
    expect(outsideOf(undefined, false)).toBe("pending");
    expect(outsideOf({ leftAt: null, disqualifiedAt: null }, false)).toBe("pending");
  });
});

describe("frases con puntos tapados", () => {
  const input = (o: Partial<MaskedInput>): MaskedInput => ({ mode: "chase", above: { name: "Nacho", gap: 110 }, weekDays: 2, goal: 3, alone: false, ...o });
  it("chase: a cuánto estás del de arriba, sin prometer qué pasa si entrenás", () => {
    expect(maskedPhrase(input({}))).toBe("Estás a 110 de Nacho.");
    expect(maskedPhrase(input({ above: { name: "Nacho", gap: 0 } }))).toBe("Empatás con Nacho.");
    expect(maskedPhrase(input({ above: null }))).toBe("Vas primero.");
    expect(maskedPhrase(input({ above: null, alone: true }))).toBe("Sos el único en la tabla.");
  });
  it("hidden: solo los días que llevás", () => {
    const hidden = (weekDays: number, goal = 3) => maskedPhrase(input({ mode: "hidden", above: null, weekDays, goal }));
    expect(hidden(0)).toBe("Llevás 0 de 3 días esta semana.");
    expect(hidden(0, 1)).toBe("Llevás 0 de 1 día esta semana.");
    expect(hidden(2)).toBe("Llevás 2 de 3 días esta semana.");
    expect(hidden(4)).toBe("Ya cumpliste tu semana.");
  });
  it("la versión corta", () => {
    expect(maskedShortPhrase(input({}))).toBe("A 110 de Nacho");
    expect(maskedShortPhrase(input({ mode: "hidden", above: null }))).toBe("2 de 3 días esta semana");
    expect(maskedShortPhrase(input({ mode: "hidden", above: null, weekDays: 3 }))).toBe("Semana cumplida");
  });
});
