import { describe, expect, it } from "vitest";
import { weightEntry } from "./weight-entry";

const FLOOR = "El mínimo es ×0,25. Si no querés que cuente, sacá la actividad de la lista.";

describe("weightEntry: lo escrito, lo que se guarda y qué se avisa", () => {
  it.each([
    ["0,7", 0.7, 0.75, "Se guarda como ×0,75"],
    ["0,1", 0.1, 0.25, "Se guarda como ×0,25"],
    ["0", 0, 0.25, FLOOR],
    ["3", 3, 2, "Se guarda como ×2"],
    ["vacío", null, 0.25, FLOOR],
    ["1, (el campo lo entrega como 1)", 1, 1, null],
    ["1,5", 1.5, 1.5, null],
    ["2", 2, 2, null],
  ])("%s", (_, typed, weight, note) => {
    expect(weightEntry(typed)).toEqual({ weight, note });
  });
});
