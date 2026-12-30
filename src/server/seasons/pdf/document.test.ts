import { constants, inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import type { ResultsDocument } from "../results";
import { printable, renderResultsPdf } from "./document";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ rank: i + 1, name: `Íñigo Ñandú ${i + 1}`, points: 500 - i }));
const doc = (o: Partial<ResultsDocument> = {}): ResultsDocument => ({
  group: "Los Bravos",
  season: "Verano",
  awards: [
    { name: "El más constante", detail: "Más días entrenados", winners: ["Flor", "Nacho"], value: "17 días", points: 10 },
    { name: "El Piernas", detail: "Más series de piernas", winners: [], value: "", points: 0 },
  ],
  podium: people(3),
  table: people(10),
  out: [{ name: "Juli", label: "Se fue", points: 260 }],
  ...o,
});
/** Cuántas letras quedaron dibujadas, contando las de todas las hojas. */
function glyphs(pdf: Buffer): number {
  const raw = pdf.toString("latin1");
  let count = 0;
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    if (raw.slice(m.index - 3, m.index) === "end") continue;
    const start = m.index + m[0].length;
    let text = "";
    try {
      text = inflateSync(pdf.subarray(start, raw.indexOf("endstream", start)), { finishFlush: constants.Z_SYNC_FLUSH }).toString("latin1");
    } catch {}
    for (const [, shown] of text.matchAll(/\[([^\]]*)\] TJ/g)) for (const [, hex] of shown.matchAll(/<([0-9a-f]+)>/gi)) count += hex.length / 4;
  }
  return count;
}
const pages = (b: Buffer) => b.toString("latin1").match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;

describe("PDF de resultados", () => {
  it("una hoja por premio, una para el podio y una para la tabla", async () => {
    const pdf = await renderResultsPdf(doc());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pages(pdf)).toBe(4);
  });
  it("una tabla larga sigue en otra hoja; sin premios ni gente no se rompe", async () => {
    expect(pages(await renderResultsPdf(doc({ table: people(80) })))).toBeGreaterThan(4);
    expect(pages(await renderResultsPdf(doc({ awards: [], podium: [], table: [], out: [] })))).toBe(2);
  });
  it("un empate de cinco en el podio entra en una hoja", async () => {
    const tied = people(5).map((p) => ({ ...p, rank: 1, name: "Maximiliano Fernández de la Reguera Etcheverry" }));
    expect(pages(await renderResultsPdf(doc({ podium: tied })))).toBe(4);
  });
  it("lo que la letra no puede imprimir se saca, en vez de salir como un signo cualquiera", () => {
    expect(printable("Łukasz 💪🏽 Ñandú")).toBe("Łukasz Ñandú");
    expect(printable("Íñigo “Pipo” O'Güemes · 2.º")).toBe("Íñigo “Pipo” O'Güemes · 2.º");
    expect(printable("💪")).toBe("Usuario");
  });
  it.each([25, 40, 80])("un nombre de %i letras sin espacios se dibuja en el premio, el podio, la tabla y el pie, también empatado", async (n) => {
    const long = "WilfridoMaximiliano".repeat(5).slice(0, n);
    const row = { rank: 1, name: long, points: 10 };
    const drawn = async (o: Partial<ResultsDocument>) => glyphs(await renderResultsPdf(doc({ awards: [], podium: [], table: [], out: [], ...o })));
    const award = (winners: string[]) => ({ awards: [{ name: "El más constante", detail: "Más días", winners, value: "17 días", points: 0 }] });
    const none = await drawn({});
    const blank = await drawn(award(["A"]));
    expect(await drawn(award([long]))).toBeGreaterThan(blank + 18);
    if (n === 80) {
      // Cortado: entero se iría por el borde de la hoja.
      expect(await drawn(award([long]))).toBeLessThan(blank + 45);
      expect(await drawn({ podium: [row, row] })).toBeLessThan(none + 150);
      expect(await drawn({ table: [row] })).toBeLessThan(none + 65);
    }
    expect(await drawn(award([long, long, "Nacho"]))).toBeGreaterThan(blank + 18 * 2 + 5);
    expect(await drawn({ podium: [row, row] })).toBeGreaterThan(none + 18 * 2);
    expect(await drawn({ table: [row], out: [{ name: long, label: "Se fue", points: 1 }] })).toBeGreaterThan(none + 18 * 2);
    expect(await drawn({ group: long, season: long })).toBeGreaterThan(none);
    expect(pages(await renderResultsPdf(doc({ ...award(Array.from({ length: 12 }, () => long)), podium: [row, row, row, row, row] })))).toBe(3);
  });
});
