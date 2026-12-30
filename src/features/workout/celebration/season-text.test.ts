import { expect, it } from "vitest";
import { chaseText } from "./season-text";

const ahead = { name: "Nacho", gap: 30, gapBefore: 50 };

it("la frase de la tabla", () => {
  expect(chaseText({ passed: [], ahead })).toBe("Nacho te lleva 30. Eran 50.");
  expect(chaseText({ passed: ["Nacho"], ahead: { name: "Flor", gap: 12, gapBefore: 40 } })).toBe("Pasaste a Nacho. Flor te lleva 12.");
  expect(chaseText({ passed: ["Nacho", "Maca"], ahead: null })).toBe("Pasaste a Nacho y Maca. Vas primero.");
  expect(chaseText({ passed: [], ahead: null })).toBeNull();
});

it("empatados en puntos: nadie te lleva cero", () => {
  expect(chaseText({ passed: [], ahead: { ...ahead, gap: 0 } })).toBeNull();
  expect(chaseText({ passed: ["Maca"], ahead: { ...ahead, gap: 0 } })).toBe("Pasaste a Maca.");
});

it("con el Duelo dibujado, solo lo que el Duelo no dice", () => {
  const duel = (s: Parameters<typeof chaseText>[0]) => chaseText(s, { withDuel: true });
  expect(duel({ passed: [], ahead })).toBe("Le descontaste 20.");
  expect(duel({ passed: ["Nacho"], ahead: { name: "Flor", gap: 12, gapBefore: 40 } })).toBe("Pasaste a Nacho.");
  expect(duel({ passed: ["Nacho", "Maca"], ahead: null })).toBe("Pasaste a Nacho y a Maca. Vas primero.");
  expect(duel({ passed: ["Nacho", "Maca", "Flor"], ahead })).toBe("Pasaste a Nacho, a Maca y a Flor.");
  // No sumó, o ya iba primero.
  expect(duel({ passed: [], ahead: { ...ahead, gapBefore: 30 } })).toBeNull();
  expect(duel({ passed: [], ahead: null })).toBeNull();
});
