import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn con los tokens de Juego", () => {
  it("un tamaño y un color conviven", () => {
    expect(cn("text-ui-sm", "text-fg-muted")).toBe("text-ui-sm text-fg-muted");
    expect(cn("text-field", "text-on-tone")).toBe("text-field text-on-tone");
  });

  it("gana el último tamaño, sea nuevo o de Tailwind", () => {
    expect(cn("text-ui-sm", "text-ui-lg")).toBe("text-ui-lg");
    expect(cn("text-ui-sm", "text-xs")).toBe("text-xs");
    expect(cn("text-base", "text-ui-md")).toBe("text-ui-md");
  });

  it("font-title y font-number reemplazan al peso, no a la familia", () => {
    expect(cn("font-bold", "font-title")).toBe("font-title");
    expect(cn("font-sans", "font-number")).toBe("font-sans font-number");
  });

  it("los radios propios se pisan entre sí y con los de Tailwind", () => {
    expect(cn("rounded-key", "rounded-2xl")).toBe("rounded-2xl");
    expect(cn("rounded-card", "rounded-sheet")).toBe("rounded-sheet");
  });
});
