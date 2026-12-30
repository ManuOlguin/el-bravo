import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";

const kinds = {
  info: { icon: "bell", box: "bg-well", mark: "text-fg-muted" },
  success: { icon: "check", box: "bg-well", mark: "text-primary" },
  danger: { icon: "alert", box: "bg-danger/15", mark: "text-danger-text" },
} as const satisfies Record<string, { icon: IconName; box: string; mark: string }>;

/** Algo que hay que saber, en el lugar donde pasa: un error al guardar, un borrador recuperado. No es un toast ni flota. */
export function InlineNotice({
  kind = "info",
  children,
  action,
  className,
}: {
  kind?: keyof typeof kinds;
  children: React.ReactNode;
  /** Un botón chico ("Reintentar"). Si no entra, baja de renglón. */
  action?: React.ReactNode;
  className?: string;
}) {
  const k = kinds[kind];
  return (
    <div
      role={kind === "danger" ? "alert" : "status"}
      className={cn("flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 rounded-key py-2 pr-2.5 pl-3.5", k.box, className)}
    >
      <Icon name={k.icon} size={20} className={cn("shrink-0", k.mark)} />
      <div className="min-w-[min(10rem,100%)] flex-1 text-ui-sm font-semibold">{children}</div>
      {action ? <div className="ml-auto shrink-0">{action}</div> : null}
    </div>
  );
}
