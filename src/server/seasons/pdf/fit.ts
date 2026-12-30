/**
 * Que ningún nombre se salga de la hoja. La biblioteca no parte palabras: una más ancha que su caja sigue de largo
 * hacia la derecha y se lleva el renglón entero. Se mide de más (cada letra, con el ancho de la más ancha de su grupo) y se corta con "…".
 */
const WIDTHS: [RegExp, number][] = [
  [/[WMmŒÆæœ—…]/, 1.1],
  [/[ !',.:;ijl·‘’‚]/, 0.32],
  [/[()*I[\]`f|]/, 0.4],
  [/[rtJ1"/\\_{}“”„-]/, 0.5],
  [/[A-FHKLNPR-VXYZ&]/, 0.8],
  [/[a-vx-z0-9#$+<=>?^~ßþ]/, 0.72],
];
const letterWidth = (c: string) => {
  const base = c.normalize("NFD")[0];
  return WIDTHS.find(([re]) => re.test(base))?.[1] ?? 0.96;
};
/** En proporción al tamaño de la letra. Nunca menos que el ancho real. */
export const textWidth = (text: string) => [...text].reduce((w, c) => w + letterWidth(c), 0);

/** Lo que entra en ese ancho, con "…" si no entra todo. */
export function clip(text: string, size: number, width: number): string {
  if (textWidth(text) * size <= width) return text;
  const room = width / size - letterWidth("…");
  let out = "";
  let used = 0;
  for (const c of text) {
    used += letterWidth(c);
    if (used > room) break;
    out += c;
  }
  return `${out.trimEnd()}…`;
}

/** Corta solo las palabras que no entran en un renglón: el resto del nombre baja al siguiente. */
export const clipWords = (text: string, size: number, width: number) => text.split(" ").map((w) => clip(w, size, width)).join(" ");

/** Renglones que ocupa, o `null` si una palabra no entra. */
export function lineCount(text: string, size: number, width: number): number | null {
  const max = width / size;
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const w = textWidth(word);
    if (w > max) return null;
    const next = used ? used + letterWidth(" ") + w : w;
    if (next > max) lines++;
    used = next > max ? w : next;
  }
  return lines;
}

const SIZES = [56, 42, 32, 24, 18, 14, 11];
/** Una palabra sola no achica la letra por debajo de esto: se corta. */
const SMALLEST_WORD = 18;
const LINE = 1.41; // alto de renglón de Mona Sans

const list = (names: string[], more: number) => {
  const all = more ? [...names, `${more} más`] : names;
  return all.length < 2 ? (all[0] ?? "") : `${all.slice(0, -1).join(", ")} y ${all[all.length - 1]}`;
};

/** Los nombres en una sola frase, en la letra más grande con la que entran. Si ni en la más chica entran todos, "y N más". */
export function fitNames(names: string[], box: { width: number; height: number; largest?: number }): { text: string; size: number } {
  const clipped = names.map((n) => clipWords(n, SMALLEST_WORD, box.width - SMALLEST_WORD)); // el margen es para la coma
  const sizes = SIZES.filter((s) => s <= (box.largest ?? SIZES[0]));
  const fits = (text: string, size: number) => {
    const lines = lineCount(text, size, box.width);
    return lines !== null && lines * size * LINE <= box.height;
  };
  for (let shown = clipped.length; shown > 0; shown--) {
    const text = list(clipped.slice(0, shown), clipped.length - shown);
    const size = sizes.find((s) => fits(text, s));
    if (size) return { text, size };
  }
  return { text: list(clipped.slice(0, 1), clipped.length - 1), size: sizes[sizes.length - 1] };
}
