import { expect, it } from "vitest";
import { awardBadge, awardDescription } from "./award";

const award = { name: "El más constante", description: "Más días entrenados", points: 10 };

it("con puntos", () => {
  expect(awardBadge(award)).toBe("+10");
  expect(awardDescription(award)).toBe("Más días entrenados");
});
it("de honor", () => {
  expect(awardBadge({ points: 0 })).toBeNull();
  expect(awardDescription({ ...award, points: 0 })).toBe("Más días entrenados. De honor");
  expect(awardDescription({ ...award, points: 0 }, true)).toBe("Más días entrenados. De honor, sin puntos");
});
it("de honor, con una descripción que ya termina en punto", () => {
  expect(awardDescription({ ...award, description: "Más días entrenados.", points: 0 })).toBe("Más días entrenados. De honor");
});
it("sin puntos a la vista no dice que es de honor", () => {
  expect(awardBadge({ points: null })).toBeNull();
  expect(awardDescription({ ...award, points: null })).toBe("Más días entrenados");
});
