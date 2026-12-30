import { describe, expect, it } from "vitest";
import { CHANGELOG, CHANGELOG_VERSION } from "./changelog";
import { QUOTES, pickQuote } from "./quotes";

describe("frases y novedades", () => {
  it("pickQuote cubre de la primera a la última sin salirse", () => {
    expect(pickQuote(0)).toBe(QUOTES[0]);
    expect(pickQuote(0.999999)).toBe(QUOTES[QUOTES.length - 1]);
    expect(QUOTES.every((q) => q.quote.length > 0 && q.author.length > 0)).toBe(true);
  });

  it("el changelog cuenta primero lo que cambia para los grupos, y no nombra lo que ya no existe ni lo que todavía no salió", () => {
    expect(CHANGELOG[0]).toMatchObject({ tone: "important" });
    expect(CHANGELOG.flatMap((s) => s.items).length).toBeGreaterThan(5);
    expect(CHANGELOG_VERSION).toBe("v3 · Ene 2027");
    expect(JSON.stringify(CHANGELOG)).not.toMatch(/Leo|tema azul|Avisos en la app|bloqueado/);
    expect(JSON.stringify(CHANGELOG)).not.toMatch(/insignia|rango|empezar de cero/i); // las insignias por rango salen después del lanzamiento
  });
});
