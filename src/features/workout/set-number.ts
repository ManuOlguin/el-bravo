/** Texto de un campo de serie → número. Acepta coma o punto. `undefined`: no se puede escribir eso. */
export function parseSetNumber(text: string, decimals: boolean): number | null | undefined {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  if (!(decimals ? /^\d{1,4}(\.\d{0,2})?$/ : /^\d{1,5}$/).test(t)) return undefined;
  return Number(t);
}

/** Número → texto del campo: coma decimal y sin punto de miles, para que se pueda volver a leer. */
export const showSetNumber = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
