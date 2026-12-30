import { expect, it } from "vitest";
import { activityLinkLabel, photoLabel } from "./activity";

it("nombres de los links de la tarjeta", () => {
  expect(activityLinkLabel("Tren superior", false)).toBe("Abrir Tren superior");
  expect(activityLinkLabel("Tren superior", true)).toBe("Abrir tu Tren superior");
  expect(photoLabel("Flor", 1)).toBe("Ver la foto de Flor");
  expect(photoLabel("Flor", 2)).toBe("Ver las 2 fotos de Flor");
});
