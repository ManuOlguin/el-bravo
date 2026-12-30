import { describe, expect, it } from "vitest";
import { routineMuscles } from "./muscles";

const press = [{ groupKey: "chest", percentage: 70 }, { groupKey: "arms", percentage: 30 }];

describe("routineMuscles", () => {
  it("series por porcentaje, sumado por grupo, el que más pesa primero", () => {
    expect(routineMuscles([
      { sets: 3, muscles: press },
      { sets: 4, muscles: [{ groupKey: "arms", percentage: 100 }] },
    ])).toEqual([{ groupKey: "arms", weight: 490 }, { groupKey: "chest", weight: 210 }]);
  });
  it("sin series o sin músculos no pesa", () => {
    expect(routineMuscles([{ sets: 0, muscles: press }, { sets: 3, muscles: [] }])).toEqual([]);
  });
});
