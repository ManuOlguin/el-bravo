import { describe, expect, it } from "vitest";
import { orderForSheet, sheetDetail, sheetShape } from "./order";

const TODAY = "2026-12-29";
const r = (id: string, uses: number, lastUsedOn: string | null) => ({ id, uses, lastUsedOn });

describe("orderForSheet", () => {
  // Como las manda el servidor: la usada más recientemente primero, las nunca usadas al final.
  const list = [r("ayer", 9, "2026-12-28"), r("semana", 7, "2026-12-22"), r("mes", 5, "2026-11-30"), r("nueva", 0, null)];

  it("primero la que toca (la misma que proponen Inicio y Rutinas); después, la más reciente", () =>
    expect(orderForSheet(list, TODAY).map((x) => x.id)).toEqual(["mes", "ayer", "semana", "nueva"]));
  it("sin rutinas, nada", () => expect(orderForSheet([], TODAY)).toEqual([]));
  it("con una sola, esa", () => expect(orderForSheet([r("a", 0, null)], TODAY).map((x) => x.id)).toEqual(["a"]));
});

describe("sheetDetail", () => {
  it("la primera, si ya la hizo otro día: Te toca", () => expect(sheetDetail(r("a", 5, "2026-12-22"), true, TODAY)).toBe("Te toca"));
  it("la primera, si la hizo hoy o nunca: lo que pasó", () => {
    expect(sheetDetail(r("a", 5, TODAY), true, TODAY)).toBe("Hoy");
    expect(sheetDetail(r("a", 0, null), true, TODAY)).toBe("Todavía no la hiciste");
  });
  it("las demás: hace cuánto", () => expect(sheetDetail(r("a", 5, "2026-12-24"), false, TODAY)).toBe("Hace 5 días"));
});

describe("sheetShape", () => {
  it.each([[0, "empty"], [1, "poster"], [2, "pair"], [3, "row"], [8, "row"]] as const)("%i rutinas: %s", (n, shape) => expect(sheetShape(n)).toBe(shape));
});
