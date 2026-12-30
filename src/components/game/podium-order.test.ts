import { describe, expect, it } from "vitest";
import { podiumOrder } from "./podium-order";

describe("podiumOrder", () => {
  it("segundo, primero, tercero", () => {
    expect(podiumOrder(["a", "b", "c", "d"])).toEqual([{ entry: "b", step: 2 }, { entry: "a", step: 1 }, { entry: "c", step: 3 }]);
  });
  it("con menos de tres no deja huecos", () => {
    expect(podiumOrder(["a", "b"]).map((x) => x.step)).toEqual([2, 1]);
    expect(podiumOrder([])).toEqual([]);
  });
});
