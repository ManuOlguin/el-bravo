import { describe, expect, it } from "vitest";
import { countText, emptyPeople, firstName } from "./people-view";

describe("textos de Rutinas de tu gente", () => {
  it("cuántas rutinas públicas tiene", () => {
    expect(countText(0)).toBe("Sin rutinas públicas");
    expect(countText(1)).toBe("1 rutina");
    expect(countText(3)).toBe("3 rutinas");
  });
  it("el nombre de pila, para \"Las de Nacho\"", () => {
    expect(firstName("Nacho Peralta")).toBe("Nacho");
    expect(firstName("  Malena ")).toBe("Malena");
    expect(firstName(null)).toBe("esta persona");
  });
  it("sin gente: invita. Con gente y sin rutinas: lo dice con el número", () => {
    expect(emptyPeople(0)).toMatchObject({ kind: "nobody", title: "Todavía no seguís a nadie" });
    expect(emptyPeople(1)).toMatchObject({ kind: "no-routines", title: "Nadie de tu gente compartió una rutina", description: expect.stringContaining("Tu gente es 1 persona y no tiene") });
    expect(emptyPeople(7)).toMatchObject({ kind: "no-routines", description: expect.stringContaining("Tu gente son 7 personas y ninguna tiene") });
  });
});
