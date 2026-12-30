/**
 * Cuándo se llegó a cada nivel. La base guarda solo la fecha del nivel actual, y esa es la del recálculo: acá sale
 * de los entrenamientos, o de los momentos que cuenta la métrica (`BadgeEvents`). Sirve porque ninguna métrica baja al
 * sumar un entrenamiento. Puro.
 */
import { computeMetric, METRIC_SOURCE, type MetricContext, type MetricKey, type MetricParams } from "./metrics";
import type { EventMetric } from "./events";

const isEvent = (key: MetricKey): key is EventMetric => METRIC_SOURCE[key] !== "activities";
const byTime = (a: Date, b: Date) => a.getTime() - b.getTime();

export function levelDates(key: MetricKey, params: MetricParams, levels: { level: number; threshold: number }[], ctx: MetricContext): Map<number, Date> {
  const out = new Map<number, Date>();
  if (isEvent(key)) {
    const moments = [...(ctx.events?.[key] ?? [])].sort(byTime);
    for (const { level, threshold } of levels) if (threshold > 0 && moments.length >= threshold) out.set(level, moments[threshold - 1]);
    return out;
  }
  const sorted = [...ctx.activities].sort((a, b) => byTime(a.startedAt, b.startedAt));
  const reaches = (count: number, threshold: number) => computeMetric(key, params, { ...ctx, activities: sorted.slice(0, count) }) >= threshold;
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
