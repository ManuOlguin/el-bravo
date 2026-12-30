import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");

/** Valor de un token de `@theme`, siguiendo un `var()`. */
function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`Falta --color-${name}`);
  const ref = m[1].match(/^var\(--color-([\w-]+)\)$/);
  return ref ? token(ref[1]) : m[1].trim();
}

/** Valor de una variable dentro de una utilidad (`@utility tone-green { … }`). */
function inUtility(utility: string, variable: string): string {
  const block = css.match(new RegExp(`@utility ${utility} \\{([\\s\\S]*?)\\n\\}`));
  const m = block?.[1].match(new RegExp(`--${variable}:\\s*(#[0-9a-f]{6});`));
  if (!m) throw new Error(`Falta --${variable} en ${utility}`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** El rojo de los textos de error: el de siempre, salvo que el módulo ponga el suyo. */
function dangerText(utility?: string): string {
  const block = utility && css.match(new RegExp(`@utility ${utility} \\{([\\s\\S]*?)\\n\\}`))?.[1];
  const own = block && block.match(/--color-danger-text:\s*(?:var\(--color-([\w-]+)\)|(#[0-9a-f]{6}));/);
  return own ? (own[2] ?? token(own[1])) : token("danger");
}
/** `top` con esa opacidad sobre `under`. */
function blend(top: string, under: string, alpha: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(channel(top, i) * alpha + channel(under, i) * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

describe("paleta Juego", () => {
  it("fondo, módulo y lima son los de la identidad", () => {
    expect([token("bg"), token("surface-1"), token("primary"), token("on-primary")]).toEqual(["#1f2221", "#2c302e", "#b8f135", "#13210a"]);
  });

  it("no queda nada de los temas viejos", () => {
    expect(css).not.toMatch(/data-theme|montserrat/i);
  });

  it.each([
    ["fg", "surface-3"],
    ["fg-muted", "surface-1"],
    ["fg-muted", "surface-2"],
    ["fg-subtle", "surface-3"],
    ["fg-muted", "well"],
    ["on-primary", "primary-high"],
    ["on-primary", "primary-strong"],
    ["on-danger", "danger-key"],
    ["danger", "surface-1"],
    ["danger", "surface-2"],
    ["on-medal", "bronze"],
    ["fg", "blue-deep"],
    ["fg", "green-deep"],
    ["fg", "orange-deep"],
    ["fg", "pink-deep"],
  ])("%s sobre %s llega a 4,5:1", (text, background) => {
    expect(contrast(token(text), token(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["green", "orange", "blue", "pink"])("el texto de apoyo de %s llega a 4,5:1 en la parte más clara del módulo", (tone) => {
    expect(contrast(inUtility(`tone-${tone}`, "color-on-tone"), token(`${tone}-deep`))).toBeGreaterThanOrEqual(4.5);
  });

  // El texto de error de `Field` y `DateInput` va directo sobre el módulo; el de `Pill`, sobre su propio velo rojo.
  it.each([
    ["gris", token("surface-1"), dangerText()],
    ...["green", "orange", "blue", "pink"].flatMap((tone) => [
      [`${tone}, parte clara`, token(`${tone}-deep`), dangerText(`tone-${tone}`)],
      [`${tone}, parte oscura`, token(`${tone}-deeper`), dangerText(`tone-${tone}`)],
    ]),
    ["semana cumplida, parte clara", inUtility("tone-met", "met-from"), dangerText("tone-met")],
    ["semana cumplida, parte oscura", inUtility("tone-met", "met-to"), dangerText("tone-met")],
  ])("un error se lee sobre %s: 4,5:1 o más", (_, background, text) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text, blend(token("danger"), background, 0.15))).toBeGreaterThanOrEqual(4.5);
  });

  it("los errores de las primitivas usan ese rojo, no el fijo", () => {
    for (const file of ["form", "DateInput", "InlineNotice", "Chip"]) {
      const source = readFileSync(`src/components/ui/${file}.tsx`, "utf8");
      expect(source).toContain("text-danger-text");
      expect(source).not.toMatch(/text-danger(?!-text)/);
    }
  });

  it("la semana cumplida se lee: tinta oscura sobre naranja encendido", () => {
    expect(contrast(token("on-orange"), inUtility("tone-met", "met-to"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(inUtility("tone-met", "color-on-tone"), inUtility("tone-met", "met-to"))).toBeGreaterThanOrEqual(4.5);
  });

  it("el lugar del canto de una tecla no le gana al espaciado del contenedor (`space-y-*`, `mb-*`)", () => {
    expect(css).toMatch(/@layer base \{[\s\S]*?\n  \.key \{\n    margin-bottom: var\(--spacing-edge\);/);
    expect(css.match(/@utility key \{([\s\S]*?)\n\}/)![1]).not.toContain("margin");
  });

  it("una sombra que pida la pantalla (`shadow-card`) no borra el canto: la tecla lo escribe con más peso", () => {
    const key = css.match(/@utility key \{([\s\S]*?)\n\}/)![1];
    expect(key).toMatch(/&\.key \{\n\s+box-shadow: 0 var\(--spacing-edge\) 0 var\(--key-edge\);/);
    // Hundida y deshabilitada van después: con el mismo peso, gana la última.
    expect(key.indexOf("&.key {")).toBeLessThan(key.indexOf("&:active"));
  });

  it("los cinco tamaños de letra, y ninguno más", () => {
    const sizes = [...css.matchAll(/--text-(ui-\w+):\s*([\d.]+)rem;/g)].map((m) => [m[1], Number(m[2]) * 16]);
    expect(sizes).toEqual([
      ["ui-xs", 13],
      ["ui-sm", 15],
      ["ui-md", 18],
      ["ui-lg", 24],
      ["ui-xl", 34],
    ]);
  });
});
