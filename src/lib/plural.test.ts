import { describe, expect, it } from "vitest";
import { plural } from "./plural";

describe("plural", () => {
  it("uno, varios y ninguno", () => {
    expect([1, 5, 0].map((n) => plural(n, "serie", "series"))).toEqual(["1 serie", "5 series", "0 series"]);
  });
  it("miles con punto", () => expect(plural(12500, "punto", "puntos")).toBe("12.500 puntos"));
});
