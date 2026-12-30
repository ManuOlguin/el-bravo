import { describe, expect, it } from "vitest";
import { catalogKey, emojiOfKey, isCatalogEmoji, REACTION_CATALOG, REACTION_CATEGORIES, reactionKey } from "./reaction-catalog";
import { REACTION_EMOJIS } from "./reaction-types";

describe("catálogo de reacciones", () => {
  it("144 emojis en 6 categorías de 24, sin repetir", () => {
    expect(REACTION_CATEGORIES.map((c) => [c.label, c.emojis.length])).toEqual([
      ["Caras", 24],
      ["Gestos", 24],
      ["Deporte", 24],
      ["Comida y bebida", 24],
      ["Corazones y símbolos", 24],
      ["Festejo y premios", 24],
    ]);
    expect(REACTION_CATALOG).toHaveLength(144);
    expect(new Set(REACTION_CATALOG).size).toBe(144);
    expect(new Set(REACTION_CATEGORIES.map((c) => c.id)).size).toBe(6);
  });

  it("cada emoji es una sola imagen y se dibuja como emoji, no como texto", () => {
    const graphemes = new Intl.Segmenter("es", { granularity: "grapheme" });
    for (const e of REACTION_CATALOG) {
      expect([...graphemes.segment(e)], e).toHaveLength(1);
      expect(/\p{Emoji_Presentation}|\uFE0F/u.test(e), e).toBe(true);
    }
    // El selector de variación va solo en los once que lo necesitan: ninguno lo trae de más.
    expect(REACTION_CATALOG.filter((e) => e.includes("\uFE0F"))).toHaveLength(11);
  });

  it("las cinco de siempre están y conservan la clave que ya hay en la base", () => {
    expect(REACTION_EMOJIS.every(isCatalogEmoji)).toBe(true);
    expect(REACTION_EMOJIS.map(reactionKey)).toEqual(["muscle", "fire", "clap", "joy", "salute"]);
  });

  it("las demás usan sus puntos de código en hexadecimal", () => {
    expect(reactionKey("🐐")).toBe("1f410");
    expect(reactionKey(String.fromCodePoint(0x2764, 0xfe0f))).toBe("2764-fe0f");
    expect(reactionKey(String.fromCodePoint(0x1f62e, 0x200d, 0x1f4a8))).toBe("1f62e-200d-1f4a8");
  });

  it("toda clave entra en VARCHAR(16), es ASCII y no choca con otra aunque la collation ignore mayúsculas o guiones", () => {
    const keys = REACTION_CATALOG.map(reactionKey);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9-]{1,16}$/);
    expect(new Set(keys.map((k) => k.replace(/-/g, ""))).size).toBe(144);
  });

  it("ida y vuelta, y nada de afuera", () => {
    for (const e of REACTION_CATALOG) expect(emojiOfKey(catalogKey(e)!)).toBe(e);
    expect(catalogKey("🍆")).toBeNull();
    expect(emojiOfKey("1f346")).toBeNull();
    expect(isCatalogEmoji("muscle")).toBe(false);
    expect(isCatalogEmoji("👍🏽")).toBe(false);
    expect(isCatalogEmoji(null)).toBe(false);
  });
});
