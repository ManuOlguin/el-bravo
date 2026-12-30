import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clip, clipWords, fitNames, lineCount, textWidth } from "./fit";

type Font = { characterSet: number[]; unitsPerEm: number; glyphForCodePoint(c: number): { advanceWidth: number } };
// La misma biblioteca con la que el PDF lee las letras: viene con `@react-pdf/renderer`.
const { openSync } = createRequire(createRequire(import.meta.url).resolve("@react-pdf/font"))("fontkit") as { openSync(file: string): Font };
const fonts = ["mona-400", "mona-600", "mona-800", "mona-ext-400", "mona-ext-600", "mona-ext-800"].map((f) => openSync(path.join(process.cwd(), "src/server/seasons/pdf/fonts", `${f}.woff`)));
const PRINTABLE = /[\u0020-\u007e\u00a1-\u024f\u1e00-\u1eff\u2010-\u2027]/u;

const BOX = { width: 447, height: 240 };
const word = (n: number) => "WilfridoMaximiliano".repeat(5).slice(0, n);

describe("nombres que entran", () => {
  it("nunca mide de menos: es lo que evita que un renglón se salga de la hoja", () => {
    const short = fonts.flatMap((f) => f.characterSet.map((c) => [String.fromCodePoint(c), f.glyphForCodePoint(c).advanceWidth / f.unitsPerEm] as const)).filter(([c, w]) => PRINTABLE.test(c) && w > textWidth(c) + 0.001);
    expect(short).toEqual([]);
  });
  it("corta con puntos suspensivos, y solo lo que no entra", () => {
    expect(clip("Flor", 18, 400)).toBe("Flor");
    for (const n of [25, 40, 80]) {
      const cut = clip(word(n), 42, 447);
      expect(cut).toMatch(/^Wilfrido.*…$/);
      expect(textWidth(cut) * 42).toBeLessThanOrEqual(447);
    }
    expect(clipWords(`Ana ${word(80)} Paz`, 18, 400)).toMatch(/^Ana Wilf.*… Paz$/);
  });
  it.each([25, 40, 80])("una palabra de %i letras se ve, sola y empatada", (n) => {
    for (const names of [[word(n)], ["Flor", word(n), "Nacho"], Array.from({ length: 8 }, () => word(n)), [`${"W".repeat(n)}`]]) {
      const { text, size } = fitNames(names, BOX);
      const lines = lineCount(text, size, BOX.width);
      expect(lines).not.toBeNull();
      expect(lines! * size * 1.41).toBeLessThanOrEqual(BOX.height);
      for (const name of names) expect(text).toContain(name.slice(0, 8));
      expect(fitNames(names, BOX)).toEqual({ text, size });
    }
  });
  it("con un nombre corto la letra es la más grande; con muchos entran todos, y si no, dice cuántos faltan", () => {
    expect(fitNames(["Flor"], BOX)).toEqual({ text: "Flor", size: 56 });
    expect(fitNames(["Flor", "Nacho"], { ...BOX, largest: 42 })).toEqual({ text: "Flor y Nacho", size: 42 });
    const thirty = Array.from({ length: 30 }, (_, i) => `Persona Número ${i + 1}`);
    expect(fitNames(thirty, BOX).text).toMatch(/^Persona Número 1, .* y Persona Número 30$/);
    const crowd = fitNames(Array.from({ length: 200 }, (_, i) => `Persona Número ${i + 1}`), BOX);
    expect(crowd.text).toMatch(/ y \d+ más$/);
    expect(crowd.size).toBe(11);
  });
});
