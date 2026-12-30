import { cn } from "./cn";

const fills = {
  primary: "bg-primary-gradient-x",
  green: "bg-primary-gradient-x",
  orange: "bg-orange",
  blue: "bg-blue-bright",
  gold: "bg-gold",
} as const;

/** Avance. El número va siempre escrito al lado: con `label` lo pone la barra; sin `label`, la pantalla. */
export function ProgressBar({
  value,
  tone = "primary",
  label,
  className,
}: {
  /** 0..1 */
  value: number;
  tone?: keyof typeof fills;
  label?: string;
  className?: string;
}) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const pct = Math.round(v * 100);
  return (
    <div className={cn("w-full", className)}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-ui-xs text-on-tone">
          <span className="min-w-0 break-words">{label}</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-3.5 w-full overflow-hidden rounded-full bg-scrim/30"
      >
        <div className={cn("h-full rounded-full transition-[width] duration-300", fills[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
