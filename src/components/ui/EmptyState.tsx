import { cn } from "./cn";
import { EmptyFigure, type EmptyPose } from "./EmptyFigure";
import { toneClass, type Tone } from "./tone";

/** Cuando no hay nada: la figura, qué falta y qué hacer. Reemplaza al contenido del módulo, con su mismo color. */
export function EmptyState({
  tone = "gray",
  pose,
  icon,
  title,
  description,
  action,
  as: Title = "p",
  className,
}: {
  tone?: Tone;
  pose?: EmptyPose;
  /** Forma vieja: un ícono suelto. Con `pose` no se muestra. */
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Uno o dos botones. */
  action?: React.ReactNode;
  /** `h1` cuando el vacío es la pantalla entera. */
  as?: "p" | "h1" | "h2";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-card p-4", toneClass[tone], className)}>
      {pose ? (
        <EmptyFigure pose={pose} className="-my-1 -ml-2 shrink-0" />
      ) : icon ? (
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-fg/12" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <div className="min-w-[min(10rem,100%)] flex-1">
        <Title className="font-title text-ui-md break-words">{title}</Title>
        {description && <p className="mt-1 text-ui-sm text-on-tone">{description}</p>}
      </div>
      {action && <div className="mt-2 grid w-full grid-cols-1 gap-2.5">{action}</div>}
    </div>
  );
}
