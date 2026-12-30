import Link from "next/link";
import type { ReactNode } from "react";
import { cn, LinkButton } from "@/src/components/ui";
import { coverClass, coverFor } from "./cover";
import { CoverArt } from "./RoutineCover";
import { routineAction } from "./routine-state";
import type { RoutineRef } from "./types";

export type RoutinePosterProps = {
  routine: RoutineRef;
  /** "Te toca, fue hace 9 días" */
  reason: string;
  /** Un renglón por dato: `["5 ejercicios", "1 h 05, pública"]`. */
  facts: string[];
  /** Afiche bajo: el dibujo se ve entero y más chico. */
  compact?: boolean;
  inProgress?: boolean;
  startHref: string;
  /** Abre la rutina. Sin él, el nombre es solo texto. */
  href?: string;
  /** Un `IconButton` con `aria-label` "Opciones de {nombre}". */
  menu?: ReactNode;
};

/** Desde acá el nombre no entra al lado del dibujo: usa todo el ancho y el dibujo baja. */
const LONG_NAME = 8;

/** La que toca. Una por pantalla: lleva el botón principal. */
export function RoutinePoster({ routine, reason, facts, compact, inProgress, startHref, href, menu }: RoutinePosterProps) {
  const { color, figure } = coverFor(routine);
  const action = routineAction(inProgress ? "in-progress" : "next");
  return (
    <article className={cn("game-cover game-poster", coverClass[color])} data-compact={compact || undefined}>
      <CoverArt figure={figure} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <h3 data-long={routine.name.length > LONG_NAME || undefined} className={cn("game-poster-name font-title", menu ? "pr-[52px]" : null)}>
          {href ? (
            <Link href={href} className="game-open -my-[6px] block py-[6px]">
              <span className="line-clamp-2">{routine.name}</span>
            </Link>
          ) : (
            <span className="line-clamp-2">{routine.name}</span>
          )}
        </h3>
        <p className="mt-[2px] text-ui-sm font-semibold">{reason}</p>
        <div className="game-cover-soft mt-[6px] mb-[10px] text-ui-sm">
          {facts.map((fact) => (
            <p key={fact}>{fact}</p>
          ))}
        </div>
        <LinkButton variant="primary" size={compact ? "md" : "lg"} fullWidth icon="play" href={startHref} aria-label={`${action} ${routine.name}`} className="game-above mt-auto">
          {action}
        </LinkButton>
      </div>
      {menu ? <div className="game-menu">{menu}</div> : null}
    </article>
  );
}
