"use client";
import { cn } from "./cn";
import { Icon } from "./Icon";

/** Chip seleccionable (filtros, opciones). La elegida cambia de fondo, de peso y suma un tilde. */
export function Chip({
  selected = false,
  onClick,
  children,
  size = "md",
  disabled,
  className,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl whitespace-nowrap select-none",
        "transition-colors duration-100 disabled:pointer-events-none disabled:opacity-60",
        size === "sm" ? "px-3 text-ui-xs" : "px-4 text-ui-sm",
        selected ? "bg-fg font-bold text-bg" : "bg-fg/12 font-semibold text-fg active:bg-fg/20",
        className
      )}
    >
      {selected ? <Icon name="check" size={16} /> : null}
      {children}
    </button>
  );
}

const pillTones = {
  default: "bg-scrim/30 text-fg",
  primary: "bg-primary/15 text-primary",
  danger: "bg-danger/15 text-danger-text",
  gold: "bg-gold/15 text-gold",
} as const;

/** Etiqueta no interactiva (estado, nivel, categoría). */
export function Pill({
  tone = "default",
  children,
  className,
}: {
  tone?: keyof typeof pillTones;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-ui-xs font-semibold whitespace-nowrap",
        pillTones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Alias de `Pill`. No confundir con las insignias. */
export const Badge = Pill;
