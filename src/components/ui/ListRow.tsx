import Link from "next/link";
import { cn } from "./cn";
import { Icon } from "./Icon";

/** Renglón de una lista: algo a la izquierda, título, detalle y algo a la derecha. Con `href` lleva la flecha sola. */
export function ListRow({
  leading,
  title,
  detail,
  trailing,
  href,
  onClick,
  as: Tag = "li",
  className,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  /** Reemplaza a la flecha. */
  trailing?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  as?: "li" | "div";
  className?: string;
}) {
  const classes = cn(
    "flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-key px-3 py-2 text-left",
    (href || onClick) && "transition-colors hover:bg-fg/5 active:bg-fg/10",
    className
  );
  const inner = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      {/* Con la letra grande lo de los costados baja de renglón antes de partir el nombre letra por letra. */}
      <span className="min-w-[min(5rem,100%)] flex-1">
        <span className="block text-ui-sm font-semibold break-words">{title}</span>
        {detail ? <span className="block text-ui-xs text-on-tone">{detail}</span> : null}
      </span>
      {trailing ?? (href ? <Icon name="chevron-right" size={18} className="shrink-0 text-on-tone" /> : null)}
    </>
  );
  return (
    <Tag>
      {href ? (
        <Link href={href} className={classes}>
          {inner}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={classes}>
          {inner}
        </button>
      ) : (
        <div className={classes}>{inner}</div>
      )}
    </Tag>
  );
}
