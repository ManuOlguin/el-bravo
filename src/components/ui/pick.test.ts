import { describe, expect, it } from "vitest";
import { pickIndex } from "./pick";

describe("pickIndex", () => {
  it("da siempre lo mismo para la misma clave", () => {
    expect(pickIndex("user-1", "b1719", 5)).toBe(pickIndex("user-1", "b1719", 5));
  });

  it("queda dentro del rango y reparte entre todas las opciones", () => {
    const seen = new Set(Array.from({ length: 200 }, (_, i) => pickIndex(`user-${i}`, "b1719", 5)));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("la sal cambia el reparto: la cara y la portada no van atadas", () => {
    const keys = Array.from({ length: 50 }, (_, i) => `k${i}`);
    expect(keys.map((k) => pickIndex(k, "a", 5))).not.toEqual(keys.map((k) => pickIndex(k, "b", 5)));
  });
});
