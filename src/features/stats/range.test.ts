import { describe, expect, it } from "vitest";
import { DEFAULT_RANGE, pickRange, rangeLabel, rangeParam, rangePhrase, statsRange } from "./range";

const TODAY = "2027-01-05";

it("sin período, o con uno que no existe, arranca en 12 semanas", () => {
  expect(rangeLabel(DEFAULT_RANGE, TODAY)).toBe("12 semanas");
  for (const raw of [undefined, "", "year", "toString", ["4w", "all"]]) expect(statsRange(raw, TODAY)).toBe("12w");
});

it("respeta el período de la dirección", () => {
  for (const range of ["4w", "12w", "all", "this-year"]) expect(statsRange(range, TODAY)).toBe(range);
});

it("el año es el que corre, calculado", () => {
  expect(rangeLabel("this-year", TODAY)).toBe("2027");
  expect(rangePhrase("this-year", TODAY)).toBe("en 2027");
  expect(rangeLabel("this-year", "2031-06-01")).toBe("2031");
});

describe("entre dos fechas", () => {
  it("va y vuelve por la dirección, también un solo día", () => {
    for (const range of [{ from: "2026-03-03", to: "2026-04-05" }, { from: TODAY, to: TODAY }]) expect(statsRange(rangeParam(range), TODAY)).toEqual(range);
  });
  it("el fin anterior al inicio, una fecha que no existe o un inicio futuro no son un período", () => {
    for (const raw of ["2026-04-05..2026-03-03", "2026-02-30..2026-03-03", "2026-13-01..2026-03-03", "0050-01-01..2026-03-03", "2027-01-06..2027-01-09", "2026-03-03", "2026-03-03..", "2026-03-03..2026-03-04..2026-03-05"])
      expect(statsRange(raw, TODAY)).toBe("12w");
  });
  it("un fin futuro termina hoy", () => expect(statsRange("2026-12-01..2099-01-01", TODAY)).toEqual({ from: "2026-12-01", to: TODAY }));
  it("se nombra con sus fechas, y con el año si alguna no es de este", () => {
    expect(rangePhrase({ from: "2027-01-02", to: "2027-01-04" }, TODAY)).toBe("del 2 ene al 4 ene");
    expect(rangePhrase({ from: "2027-01-02", to: "2027-01-02" }, TODAY)).toBe("el 2 ene");
    expect(rangePhrase({ from: "2026-12-20", to: "2027-01-04" }, TODAY)).toBe("del 20 dic 2026 al 4 ene 2027");
    expect(rangeLabel({ from: "2027-01-02", to: "2027-01-04" }, TODAY)).toBe("2 ene al 4 ene");
    expect(rangeLabel({ from: "2027-01-02", to: "2027-01-02" }, TODAY)).toBe("2 ene");
    expect(rangeLabel({ from: "2026-12-20", to: "2027-01-04" }, TODAY)).toBe("20/12/26 al 4/1/27");
  });
  it("al elegirlas dice cuál está mal", () => {
    expect(pickRange("2026-03-03", "2026-04-05", TODAY)).toEqual({ range: { from: "2026-03-03", to: "2026-04-05" } });
    expect(pickRange("2026-04-05", "2026-03-03", TODAY)).toEqual({ errors: { to: "No puede ser antes del inicio." } });
    expect(pickRange("2027-02-01", "2027-02-02", TODAY)).toEqual({ errors: { from: "Ese día todavía no llegó.", to: "Ese día todavía no llegó." } });
    expect(pickRange("", "2026-03-03", TODAY)).toEqual({ errors: { from: "Elegí una fecha." } });
  });
});
