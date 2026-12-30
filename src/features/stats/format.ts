/** Formatos numéricos compartidos por perfil y stats (es-AR). */
const int = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

export const formatInt = (n: number) => int.format(n);
export const formatDecimal = (n: number) => oneDecimal.format(n);

/** "12 h", "1,5 h", "45 min" — para totales grandes de tiempo. */
export function formatHours(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  return `${oneDecimal.format(Math.round((minutes / 60) * 10) / 10)} h`;
}

/** "1.234 kg", "12,3 t" a partir de 10.000 kg. */
export function formatKg(kg: number): string {
  if (kg >= 10_000) return `${oneDecimal.format(Math.round(kg / 100) / 10)} t`;
  return `${int.format(kg)} kg`;
}
