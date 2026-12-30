import { describe, expect, it } from "vitest";
import { weekText } from "./week-text";

const week = { done: 2, goal: 3, justMet: false, countsDays: true, counted: true };

describe("weekText", () => {
  it("en días", () => {
    expect(weekText(week)).toEqual({ title: "2 de 3 esta semana", detail: "Sumaste un día. Para cumplirla falta 1." });
    expect(weekText({ ...week, done: 1 }).detail).toBe("Sumaste un día. Para cumplirla faltan 2.");
    expect(weekText({ ...week, done: 3, justMet: true })).toEqual({ title: "¡Semana cumplida!", detail: "Llegaste a tu objetivo de 3 días" });
    expect(weekText({ ...week, done: 1, goal: 1, justMet: true }).detail).toBe("Llegaste a tu objetivo de 1 día");
    expect(weekText({ ...week, done: 4 })).toEqual({ title: "¡4 días esta semana!", detail: "Pasaste tu objetivo de 3" });
  });

  it("el segundo del mismo día no dice que sumó", () => {
    const again = { ...week, counted: false };
    expect(weekText(again)).toEqual({ title: "2 de 3 esta semana", detail: "Este día ya estaba contado" });
    expect(weekText({ ...again, done: 3 })).toEqual({ title: "3 de 3 esta semana", detail: "Este día ya estaba contado" });
    expect(weekText({ ...again, done: 4 })).toEqual({ title: "¡4 días esta semana!", detail: "Este día ya estaba contado" });
  });

  it("antes del corte, en entrenamientos", () => {
    const old = { ...week, countsDays: false };
    expect(weekText(old).detail).toBe("Sumaste uno. Para cumplirla falta 1.");
    expect(weekText({ ...old, done: 3, justMet: true }).detail).toBe("Llegaste a tu objetivo de 3 entrenamientos");
    expect(weekText({ ...old, done: 4 }).title).toBe("¡4 entrenamientos esta semana!");
  });
});
