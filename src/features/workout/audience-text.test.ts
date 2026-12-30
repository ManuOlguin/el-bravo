import { expect, it } from "vitest";
import { audienceText } from "./audience-text";

it("nombra a dos y cuenta al resto", () => {
  expect(audienceText(["Flor", "Nacho"], 9)).toBe("Lo ven Flor, Nacho y 7 más.");
  expect(audienceText(["Flor", "Nacho"], 2)).toBe("Lo ven Flor y Nacho.");
  expect(audienceText(["Flor"], 1)).toBe("Lo ve Flor.");
  expect(audienceText([], 0)).toBeNull();
});
