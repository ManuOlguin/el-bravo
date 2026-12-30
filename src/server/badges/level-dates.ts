/**
 * Cuándo se llegó a cada nivel. La base guarda solo la fecha del nivel actual, y esa es la del recálculo: acá sale
 * de los entrenamientos. Sirve porque ninguna métrica baja al sumar un entrenamiento. Puro.
 */
import { computeMetric, type MetricContext, type MetricKey, type MetricParams } from "./metrics";

export function levelDates(key: MetricKey, params: MetricParams, levels: { level: number; threshold: number }[], ctx: MetricContext): Map<number, Date> {
  const sorted = [...ctx.activities].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const reaches = (count: number, threshold: number) => computeMetric(key, params, { ...ctx, activities: sorted.slice(0, count) }) >= threshold;
  const out = new Map<number, Date>();
  if (sorted.length === 0) return out;
  for (const { level, threshold } of levels) {
    if (!reaches(sorted.length, threshold)) continue;
    let low = 1;
    let high = sorted.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (reaches(mid, threshold)) high = mid;
      else low = mid + 1;
    }
    out.set(level, sorted[low - 1].startedAt);
  }
  return out;
}
