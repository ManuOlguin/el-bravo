"use client";
import Link from "next/link";
import { useArrow } from "@/src/lib/nav/back";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type PageHeaderProps = {
  title: string;
  detail?: string;
  /** A dónde va la flecha si no hay historial dentro de la app (se entró por un link o una notificación). */
  parent: string;
  action?: React.ReactNode;
  /** Para pasos que no tienen ruta: la flecha llama a esto en lugar de volver. Con cambios sin guardar (`useLeaveGuard`), antes pregunta. */
  onBack?: () => void;
  // Mezclar las dos formas no compila: antes se perdían props sin aviso.
  subtitle?: never;
  back?: never;
  actions?: never;
  className?: never;
};

/** @deprecated Props de antes de la ola 2. Cada workstream pasa sus pantallas a `PageHeaderProps`; W4 borra este tipo. */
export type LegacyPageHeaderProps = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  className?: string;
  detail?: never;
  parent?: never;
  action?: never;
};

const arrowClass =
  "grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-fg active:bg-surface-2 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg";

function normalize(props: PageHeaderProps | LegacyPageHeaderProps) {
  if (props.parent !== undefined) return props;
  const { title, subtitle, back, onBack, actions, className } = props;
  return { title, detail: subtitle, parent: back, action: actions, onBack, className };
}

/**
 * Cabecera de toda pantalla que no es raíz. La flecha hace lo mismo que el atrás del teléfono; si no hay
 * pantalla anterior de la app, abre `parent`; con cambios sin guardar (`useLeaveGuard`), pregunta. En el celular queda fija arriba.
 * La campana vive solo en las cuatro raíces (`TopBar`): acá van la flecha, el título y el botón propio de la pantalla.
 */
export function PageHeader(props: PageHeaderProps | LegacyPageHeaderProps) {
  const { title, detail, parent, action, onBack, className } = normalize(props);
  const goBack = useArrow(parent ?? "/home", onBack);
  const arrow = !!onBack || !!parent;

  return (
    <header
      className={cn(
        "mb-3",
        arrow && "sticky top-[env(safe-area-inset-top)] z-20 -mx-4 -mt-4 bg-bg px-2 py-1 sm:static sm:mx-0 sm:mt-0 sm:px-0",
        className
      )}
    >
      {/* El título mide al menos su palabra más larga: si no entran los dos, la acción baja de renglón. Una palabra más ancha que la pantalla sí se parte. */}
      <div className="flex min-h-13 flex-wrap items-center gap-x-1">
        {parent ? (
            // Es un link al padre para que ande antes de que cargue el JavaScript; después, el toque usa la regla de volver.
            <Link
              href={parent}
              aria-label="Volver"
              className={arrowClass}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                goBack();
              }}
            >
              <Icon name="chevron-left" />
            </Link>
        ) : (
          onBack && (
            <button type="button" aria-label="Volver" onClick={goBack} className={arrowClass}>
              <Icon name="chevron-left" />
            </button>
          )
        )}
        <div className="min-w-min flex-1">
          <h1
            className="font-title text-ui-lg min-w-[min(7.5rem,40vw)] max-w-[min(100vw-2.5rem,40rem)] break-words"
            style={{ fontSize: "min(1.5rem, 8.4vw)" }}
          >
            {title}
          </h1>
          {detail && <p className="text-ui-sm text-fg-muted">{detail}</p>}
        </div>
        {action && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1 pr-2 sm:pr-0">{action}</div>}
      </div>
    </header>
  );
}
