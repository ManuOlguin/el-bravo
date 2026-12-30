import { describe, expect, it } from "vitest";
import { splitTiles } from "./category-tiles";
import type { CategoryOption } from "./types";

const cat = (slug: string): CategoryOption => ({ id: slug, slug, name: slug, usesExercises: false });
const cats = [..."abcdefghijk"].map(cat);
const ids = (list: CategoryOption[]) => list.map((c) => c.id).join("");

describe("splitTiles", () => {
  it("'Otra' va siempre a la vista, última, aunque nunca la hayas usado", () => {
    const { tiles, more } = splitTiles([...cats, cat("other")], null);
    expect(tiles).toHaveLength(9);
    expect(ids(tiles)).toBe("abcdefghother");
    expect(ids(more)).toBe("ijk");
  });

  it("aunque sea la que más usás, sigue última", () => {
    expect(ids(splitTiles([cat("other"), ...cats], "other").tiles)).toBe("abcdefghother");
  });

  it("la elegida que no entraba ocupa la primera baldosa", () => {
    const { tiles, more } = splitTiles([...cats, cat("other")], "k");
    expect(ids(tiles)).toBe("kabcdefgother");
    expect(ids(more)).toBe("hij");
  });

  it("sin 'Otra' entran nueve", () => {
    expect(ids(splitTiles(cats, null).tiles)).toBe("abcdefghi");
  });
});
