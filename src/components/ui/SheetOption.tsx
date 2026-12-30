import Link from "next/link";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";

/** Renglón de una hoja: una elección (`selected`) o una acción. Lo que borra va último y en rojo. */
export function SheetOption({
  children,
  detail,
  icon,
  selected,
  danger,
  disabled,
  href,
  onClick,
}: {
  children: React.ReactNode;
  detail?: React.ReactNode;
  icon?: IconName;
  /** Definido (sí o no) solo cuando la hoja es para elegir. */
  selected?: boolean;
  danger?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const classes = cn(
    "flex min-h-13 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-surface-3 active:bg-surface-3",
    "disabled:cursor-not-allowed disabled:opacity-60",
    selected && "bg-surface-3",
    danger && "text-danger"
  );
  const inner = (
    <>
      {icon ? <Icon name={icon} size={20} className="shrink-0" /> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-ui-sm font-bold break-words">{children}</span>
        {detail ? <span className="block text-ui-xs text-fg-muted">{detail}</span> : null}
      </span>
      {selected ? <Icon name="check" size={20} className="shrink-0" /> : null}
    </>
  );
  if (href && !disabled) {
    return (
      <Link href={href} onClick={onClick} className={classes}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={selected} disabled={disabled} onClick={onClick} className={classes}>
      {inner}
    </button>
  );
}
