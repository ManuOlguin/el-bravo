import Link from "next/link";
import type { ReactNode } from "react";
import { cn, Icon } from "@/src/components/ui";
import { coverClass, coverFor } from "./cover";
import { CoverArt } from "./RoutineCover";
import { routineAction } from "./routine-state";
import type { RoutineRef, RoutineState } from "./types";

export type RoutineTileProps = {
  routine: RoutineRef;
  /** "Hace 6 días, 58 min" */
  detail: string;
  href: string;
  startHref: string;
  state?: RoutineState;
  menu?: ReactNode;
};

/** Para grillas de a dos: la ficha abre la rutina y el botón redondo la empieza. */
export function RoutineTile({ routine, detail, href, startHref, state = "normal", menu }: RoutineTileProps) {
  const { color, figure } = coverFor(routine);
  return (
    <article className={cn("game-cover game-tile", coverClass[color])} data-menu={menu ? true : undefined}>
      <CoverArt figure={figure} />
      <Link href={href} className={cn("game-open mb-[8px] flex min-h-[44px] min-w-0 flex-col justify-center", menu ? "pr-[40px]" : null)}>
        <span className="relative line-clamp-2 game-tile-name font-title">{routine.name}</span>
        <span className="game-cover-soft relative block max-w-[7rem] text-ui-xs">
          {/* Angosto para no caer sobre la figura; baja de renglón en la coma. */}
          {detail.split(/(?<=, )/).map((part) => (
            <span key={part} className="inline-block whitespace-pre-wrap">
              {part}
            </span>
          ))}
        </span>
      </Link>
      <Link href={startHref} aria-label={`${routineAction(state)} ${routine.name}`} className="game-play game-above mt-auto">
        <Icon name={state === "done-today" ? "check" : "play"} size={18} />
      </Link>
      {menu ? <div className="game-menu">{menu}</div> : null}
    </article>
  );
}
