/** Cuándo se publican solos los resultados que nadie tocó (C1). Puro. */
const DAY = 86_400_000;
export const AUTO_PUBLISH_DAYS = 7;
export const WARN_BEFORE_DAYS = 2;
/** El cron que publica corre de madrugada y el que avisa, a la mañana: entre uno y otro hay menos de 48 h. */
export const MIN_WARNING_MS = 36 * 3_600_000;

export type PendingSeason = {
  finalizedAt: Date | null;
  resultsPublishedAt: Date | null;
  resultsOpenedAt: Date | null;
  resultsDelivery: string | null;
};
export type PendingStep = { kind: "none" } | { kind: "warn" } | { kind: "remind"; week: number };

const touched = (s: PendingSeason) => !!s.resultsOpenedAt || !!s.resultsDelivery;

/** Qué notificación les toca hoy a los admins. */
export function pendingStep(s: PendingSeason, now: Date): PendingStep {
  if (!s.finalizedAt || s.resultsPublishedAt) return { kind: "none" };
  if (touched(s)) {
    const week = Math.floor((now.getTime() - (s.resultsOpenedAt ?? s.finalizedAt).getTime()) / (7 * DAY));
    return week >= 1 ? { kind: "remind", week } : { kind: "none" };
  }
  const age = now.getTime() - s.finalizedAt.getTime();
  return age >= (AUTO_PUBLISH_DAYS - WARN_BEFORE_DAYS) * DAY ? { kind: "warn" } : { kind: "none" };
}

/** `warnedAt`: la primera notificación de este cierre. `reachable`: algún admin tiene prendida esa notificación. */
export function canAutoPublish(s: PendingSeason, now: Date, warning: { warnedAt: Date | null; reachable: boolean }): boolean {
  if (!s.finalizedAt || s.resultsPublishedAt || touched(s)) return false;
  if (now.getTime() - s.finalizedAt.getTime() < AUTO_PUBLISH_DAYS * DAY) return false;
  if (!warning.reachable) return true;
  return !!warning.warnedAt && now.getTime() - warning.warnedAt.getTime() >= MIN_WARNING_MS;
}
