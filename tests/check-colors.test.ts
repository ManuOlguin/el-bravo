import { describe, expect, it } from "vitest";
import { findColors } from "../scripts/check-colors.mjs";

describe("findColors", () => {
  it("encuentra hex de 3, 4, 6 y 8 cifras", () => {
    expect(findColors('fill="#fff" a="#fff8" b="#1f2221" c="#1f2221cc"')).toEqual(["#fff", "#fff8", "#1f2221", "#1f2221cc"]);
  });

  it("no confunde una entidad HTML con un hex", () => {
    expect(findColors("&#8217; &#039;")).toEqual([]);
  });

  it("encuentra funciones de color con números, no con variables", () => {
    expect(findColors('"rgb(10, 10, 10)" "oklch(0.7 0.1 120)"')).toHaveLength(2);
    expect(findColors('"rgb(var(--x))" "color-mix(in srgb, var(--color-fg) 25%, transparent)"')).toEqual([]);
  });

  it("encuentra las clases de la paleta de Tailwind", () => {
    expect(findColors('"bg-red-500 hover:text-white border-t-black/40 from-lime-300"')).toEqual([
      "bg-red-500",
      "text-white",
      "border-t-black",
      "from-lime-300",
    ]);
  });

  it("deja pasar los tokens, aunque se llamen como un color", () => {
    expect(findColors('"bg-orange text-pink bg-blue-deep from-green-deeper bg-scrim/60 text-on-tone tone-green"')).toEqual([]);
  });

  it("en la hoja de tokens solo acepta colores como valor de una variable", () => {
    const css = ":root {\n  --color-bg: #1f2221;\n}\n.a { color: #fff; }";
    expect(findColors(css, { tokens: true })).toEqual(["#fff"]);
    expect(findColors(css)).toEqual(["#1f2221", "#fff"]);
  });
});
