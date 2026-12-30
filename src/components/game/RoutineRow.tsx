import Link from "next/link";
import type { ReactNode } from "react";
import { cn, Icon, LinkButton } from "@/src/components/ui";
import { RoutineCover } from "./RoutineCover";
import { routineAction } from "./routine-state";
import type { RoutineRef, RoutineState } from "./types";

export type RoutineRowProps = {
  routine: RoutineRef;
  /** "Hoy, 1 h 04" */
  detail: string;
  href: string;
  /** Sin él no hay botón: la rutina de otra persona. */
  startHref?: string;
  state?: RoutineState;
  menu?: ReactNode;
  /** Reemplaza al botón: las reacciones que recibió lo de hoy. */
  right?: ReactNode;
};

/** Una rutina en una lista. Va adentro de un `ul`. */
export function RoutineRow({ routine, detail, href, startHref, state = "normal", menu, right }: RoutineRowProps) {
  const action = routineAction(state);
  // "En curso," va en lima: es lo tuyo, y sigue abierto.
  const live = state === "in-progress" ? detail.match(/^En curso,?/)?.[0] : undefined;
  return (
    <li className={cn("game-routine-row", state === "in-progress" && "tone-green")} data-state={state}>
      <Link href={href} className="flex min-h-[56px] min-w-[min(9.5rem,100%)] flex-1 items-center gap-[12px]">
        <span className="relative">
          <RoutineCover routine={routine} />
          {state === "done-today" ? (
            <span className="game-seal">
              <Icon name="check" size={16} />
            </span>
          ) : null}
        </span>
        <span className="min-w-0">
          <b className="line-clamp-2 text-ui-md">{routine.name}</b>
          <span className="block text-ui-xs text-balance text-on-tone">
            {live ? <b className="text-primary">{live}</b> : null}
            {live ? detail.slice(live.length) : detail}
          </span>
        </span>
      </Link>
      {right ??
        (startHref ? (
          <LinkButton variant={state === "in-progress" ? "primary" : "secondary"} size="sm" href={startHref} aria-label={`${action} ${routine.name}`}>
            {action}
          </LinkButton>
        ) : null)}
      {menu}
    </li>
  );
}
