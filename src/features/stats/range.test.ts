import { expect, it } from "vitest";
import { DEFAULT_RANGE, RANGE_LABEL, statsRange } from "./range";

it("sin período, o con uno que no existe, arranca en 12 semanas", () => {
  expect(RANGE_LABEL[DEFAULT_RANGE]).toBe("12 semanas");
  for (const raw of [undefined, "", "year", "toString", ["4w", "all"]]) expect(statsRange(raw)).toBe("12w");
});

it("respeta el período de la dirección", () => {
  for (const range of ["4w", "12w", "all"]) expect(statsRange(range)).toBe(range);
});
