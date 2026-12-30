import { describe, expect, it } from "vitest";
import { addLabel, pickedToast, rowDetail } from "./picker-text";

describe("textos del selector", () => {
  it("botón", () => expect([1, 3].map(addLabel)).toEqual(["Agregar 1 ejercicio", "Agregar 3 ejercicios"]));
  it("fila", () => {
    expect(rowDetail({ primaryGroupKey: "chest", equipment: "barbell", measureType: "reps" })).toBe("Pecho · Barra");
    expect(rowDetail({ primaryGroupKey: null, equipment: "bodyweight", measureType: "duration" })).toBe("Peso corporal · por tiempo");
  });
  it("mensaje", () => {
    expect(pickedToast(["Plancha"])).toBe("Agregaste Plancha");
    expect(pickedToast(["Plancha", "Remo"])).toBe("Agregaste 2 ejercicios");
    expect(pickedToast(["Remo"], "Plancha")).toBe("Cambiaste Plancha por Remo");
  });
});
