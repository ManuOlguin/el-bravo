import Link from "next/link";
import type { ReactNode } from "react";
import { whoName, type Who } from "@/src/components/ui";
import { Face } from "./Face";

/** Una persona en una lista. `action` es un botón chico ("Seguir") o un `IconButton` con el menú. */
export function PersonRow({ who, detail, href, action }: { who: Who; detail?: string; /** Sin él (cuenta eliminada) no se toca. */ href?: string; action?: ReactNode }) {
  const className = "flex min-h-[56px] min-w-0 flex-1 items-center gap-[12px]";
  const inside = (
    <>
      <Face who={who} />
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 text-ui-sm">{whoName(who)}</b>
        {detail ? <span className="block text-ui-xs text-on-tone">{detail}</span> : null}
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-[8px]">
      {href ? (
        <Link href={href} className={className}>
          {inside}
        </Link>
      ) : (
        <span className={className}>{inside}</span>
      )}
      {action}
    </li>
  );
}
