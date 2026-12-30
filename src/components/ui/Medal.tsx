import { cn } from "./cn";

const R = 41;
const POINTS = 12;

/** Contorno festoneado de una medalla o de un premio. Se pinta con `--medal-edge` y `--medal-face`. */
export function Scallop({ className, face = 33 }: { className?: string; face?: number }) {
  const step = (Math.PI * 2) / POINTS;
  const at = (i: number) => `${(50 + R * Math.cos(i * step)).toFixed(2)} ${(50 + R * Math.sin(i * step)).toFixed(2)}`;
  const arc = (R * Math.sin(step / 2) * 1.08).toFixed(2);
  const d = `M${at(0)}${Array.from({ length: POINTS }, (_, i) => `A${arc} ${arc} 0 0 1 ${at(i + 1)}`).join("")}Z`;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path d={d} fill="var(--medal-edge)" />
      <circle cx="50" cy="50" r={face} fill="var(--medal-face)" />
    </svg>
  );
}

const medals: Record<number, string> = {
  0: "[--medal-edge:color-mix(in_srgb,var(--color-fg)_25%,transparent)] [--medal-face:color-mix(in_srgb,var(--color-scrim)_30%,transparent)]",
  1: "text-on-medal [--medal-edge:var(--color-gold-edge)] [--medal-face:var(--color-gold)]",
  2: "text-on-medal [--medal-edge:var(--color-silver-edge)] [--medal-face:var(--color-silver)]",
  3: "text-on-medal [--medal-edge:var(--color-bronze-edge)] [--medal-face:var(--color-bronze)]",
};

/** Puesto: medalla festoneada en el podio, círculo liso del cuarto en adelante. `rank={0}` es la medalla vacía: nadie la ganó todavía. */
export function Medal({ rank, size = 48, className }: { rank: number; size?: number; className?: string }) {
  const scalloped = rank <= 3;
  return (
    <span
      role={rank ? "img" : undefined}
      aria-label={rank ? `Puesto ${rank}` : undefined}
      aria-hidden={rank ? undefined : true}
      className={cn(
        "relative inline-grid shrink-0 place-items-center font-number",
        scalloped ? medals[rank] : "text-fg",
        className
      )}
      // El número es parte del dibujo: se mide con la medalla y no con la letra del teléfono, que al 200 % lo sacaba afuera.
      style={{ width: size, height: size, fontSize: size * 0.5, lineHeight: 1 }}
    >
      {scalloped ? (
        <Scallop className="absolute inset-0 h-full w-full" />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-[4%] rounded-full bg-scrim/30 shadow-[inset_0_0_0_3px_color-mix(in_srgb,var(--color-fg)_25%,transparent)]"
        />
      )}
      {rank ? (
        <span aria-hidden="true" className="relative">
          {rank}
        </span>
      ) : null}
    </span>
  );
}
