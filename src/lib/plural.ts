const NUMBER = new Intl.NumberFormat("es-AR");

/** "1 serie", "5 series", "12.500 puntos". */
export function plural(n: number, one: string, many: string): string {
  return `${NUMBER.format(n)} ${n === 1 ? one : many}`;
}
