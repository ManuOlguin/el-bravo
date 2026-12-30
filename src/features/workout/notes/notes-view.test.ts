import { describe, expect, it } from "vitest";
import { clip, publicHelp } from "./notes-view";

describe("textos de las notas", () => {
  it("la ayuda de la pública dice quién la ve, con las mismas personas que \"Lo ven…\"", () => {
    expect(publicHelp("Lo ven Nacho Peralta, Juli Romero y 7 más.")).toBe("La ven con el entrenamiento Nacho Peralta, Juli Romero y 7 más.");
    expect(publicHelp("Lo ve Nacho Peralta.")).toBe("La ve con el entrenamiento Nacho Peralta.");
  });
  it("sin nadie que la vea todavía, lo dice", () => expect(publicHelp(null)).toBe("La van a ver con el entrenamiento quienes te sigan y la gente de tus grupos."));
  it("el tope no parte un emoji al medio", () => {
    expect(clip("a".repeat(300), 280)).toHaveLength(280);
    expect(clip("a".repeat(279) + "💪", 280)).toBe("a".repeat(279));
    expect(clip("hola 💪", 280)).toBe("hola 💪");
  });
});

