"use client";
import Link from "next/link";
import { forwardRef } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";
import { Spinner } from "./Spinner";

/** `ghost` es el nombre viejo de `plain`: queda hasta que se redibuje la última pantalla que lo usa. */
export type ButtonVariant = "primary" | "secondary" | "danger" | "plain" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const base = "relative inline-flex items-center justify-center gap-2 text-center select-none";
const plain = "rounded-key font-semibold text-on-tone transition-colors hover:bg-fg/8 active:bg-fg/12 disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "key key-primary",
  secondary: "key key-secondary",
  danger: "key key-danger",
  plain,
  ghost: plain,
};

type InternalSize = ButtonSize | "icon";

// Altos mínimos, no fijos: la letra del teléfono puede crecer. Nada que se toque mide menos de 44 px.
const sizes: Record<InternalSize, string> = {
  sm: "min-h-11 px-3.5 text-ui-sm",
  md: "min-h-12 px-4.5 text-ui-sm",
  lg: "min-h-14 px-5 text-ui-md",
  icon: "h-12 w-12 min-h-11 min-w-11 shrink-0 p-0",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth,
  className,
}: { variant?: ButtonVariant; size?: InternalSize; fullWidth?: boolean; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

const iconSize = (size: InternalSize) => (size === "lg" ? 22 : 18);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pending?: boolean;
  fullWidth?: boolean;
  /** Antes del texto. */
  icon?: IconName;
};

const ButtonImpl = forwardRef<HTMLButtonElement, Omit<ButtonProps, "size"> & { size?: InternalSize }>(function Button(
  { variant = "primary", size = "md", pending = false, fullWidth, icon, className, children, disabled, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      <span className={cn("inline-flex items-center gap-2", pending && "invisible")}>
        {icon ? <Icon name={icon} size={iconSize(size)} /> : null}
        {children}
      </span>
      {pending && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner size={18} />
          <span className="sr-only">Cargando…</span>
        </span>
      )}
    </button>
  );
});

export const Button = ButtonImpl as React.ForwardRefExoticComponent<ButtonProps & React.RefAttributes<HTMLButtonElement>>;

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  fullWidth,
  icon,
  className,
  children,
  ...rest
}: React.ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean; icon?: IconName }) {
  return (
    <Link href={href} className={buttonClasses({ variant, size, fullWidth, className })} {...rest}>
      {icon ? <Icon name={icon} size={iconSize(size)} /> : null}
      {children}
    </Link>
  );
}

/** Botón de un solo ícono, de 48 × 48. `label` es lo que lee el lector de pantalla. */
export function IconButton({
  label,
  icon,
  className,
  children,
  ...rest
}: Omit<ButtonProps, "children" | "size"> & { label: string; children?: React.ReactNode }) {
  return (
    <ButtonImpl aria-label={label} title={label} variant="plain" size="icon" className={cn("rounded-2xl", className)} {...rest}>
      {icon ? <Icon name={icon} /> : children}
    </ButtonImpl>
  );
}
