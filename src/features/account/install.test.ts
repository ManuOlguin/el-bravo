import { expect, it } from "vitest";
import { installSteps } from "./install";

it("solo habla del botón cuando hay botón", () => {
  expect(installSteps("android", true)[0]).toBe("Tocá “Instalar” acá abajo.");
  expect(installSteps("android", false)[0]).toBe("Abrí el menú del navegador.");
  expect(installSteps("iphone", false)).toHaveLength(4);
});
