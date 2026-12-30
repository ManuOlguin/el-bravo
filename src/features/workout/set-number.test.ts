import { expect, it } from "vitest";
import { parseSetNumber, showSetNumber } from "./set-number";

it("coma o punto en los kilos, enteros en lo demás, vacío es null", () => {
  expect(["62,5", "62.5", "80", "62,", ""].map((t) => parseSetNumber(t, true))).toEqual([62.5, 62.5, 80, 62, null]);
  expect(["12", ""].map((t) => parseSetNumber(t, false))).toEqual([12, null]);
});
it("lo que no es un número no entra", () => {
  expect(["8a", "-5", "1,234", "12345"].map((t) => parseSetNumber(t, true))).toEqual([undefined, undefined, undefined, undefined]);
  expect(parseSetNumber("8,5", false)).toBeUndefined();
});
it("lo que se muestra se puede volver a leer", () => {
  expect([62.5, 3600, null].map(showSetNumber)).toEqual(["62,5", "3600", ""]);
  expect([62.5, 3600].map((n) => parseSetNumber(showSetNumber(n), true))).toEqual([62.5, 3600]);
});
