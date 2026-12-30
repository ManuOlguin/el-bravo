import Link from "next/link";
import { cn } from "./cn";
import { toneClass, type Tone } from "./tone";

/**
 * Módulo: una cosa, un bloque. Sin borde; el color (`tone`) lo decide de qué habla, no en qué pantalla está.
 * Con `href` se toca entero: entonces no lleva botones ni links adentro. Nunca un módulo de color dentro de otro.
 */
export function Card({
  className,
  children,
  as: Tag = "div",
  interactive = false,
  tone = "gray",
  title,
  right,
  href,
  label,
}: {
  className?: string;
  children?: React.ReactNode;
  as?: "div" | "section" | "li";
  interactive?: boolean;
  tone?: Tone;
  title?: React.ReactNode;
  /** Un dato o un link a la altura del título. */
  right?: React.ReactNode;
  href?: string;
  /** Qué es, para el lector de pantalla, si no hay `title`. */
  label?: string;
}) {
  const classes = cn(
    "rounded-card p-4",
    // El gris va como color, no como degradé: así las pantallas viejas lo siguen pisando con `bg-*`.
    tone === "gray" ? "bg-surface-1" : toneClass[tone],
    (interactive || href) && "cursor-pointer transition-[filter] duration-100 active:brightness-110",
    className
  );
  const inner = (
    <>
      {title ? (
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3">
          <h2 className="min-w-[min(6rem,100%)] flex-1 font-title text-ui-md break-words">{title}</h2>
          {/* Alto fijo: un link de 44 px sobresale sin estirar el título. */}
          {right ? <div className="flex h-7 shrink-0 items-center text-ui-sm text-on-tone">{right}</div> : null}
        </div>
      ) : null}
      {children}
    </>
  );
  if (href) {
    const link = (
      <Link href={href} aria-label={label} className={cn("block", classes)}>
        {inner}
      </Link>
    );
    return Tag === "li" ? <li>{link}</li> : link;
  }
  return (
    <Tag aria-label={label} className={classes}>
      {inner}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action }: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div className="min-w-[min(6rem,100%)] flex-1">
        <h3 className="font-title text-ui-md break-words">{title}</h3>
        {subtitle && <p className="mt-0.5 text-ui-sm text-on-tone">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const statTones = {
  default: "text-fg",
  primary: "text-primary",
  gold: "text-gold",
} as const;

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: keyof typeof statTones;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-ui-xs text-fg-muted">{label}</span>
      <span className={cn("font-number text-ui-lg break-words", statTones[tone])}>{value}</span>
      {hint && <span className="text-ui-xs text-fg-muted">{hint}</span>}
    </Card>
  );
}
