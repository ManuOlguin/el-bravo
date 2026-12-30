import type { CSSProperties } from "react";
import { Avatar, cn, type Who } from "@/src/components/ui";
import "./game.css";

/** Una cuenta eliminada llega sin foto y sin iniciales: no hay nada para dibujar. */
export const hasFace = (who: Who) => !!(who.photoUrl || who.initials);

/**
 * `Avatar` a la medida exacta de cada pieza (28, 36, 40, 52 y 64 px no están entre sus tamaños).
 * Va muda: el nombre siempre está escrito al lado o en el link. Sin cara no dibuja nada.
 */
export function Face({ who, size = 44, round }: { who: Who; size?: number; round?: boolean }) {
  if (!hasFace(who)) return null;
  return (
    <span aria-hidden className="game-face" style={{ width: size, height: size, "--face": `${size}px` } as CSSProperties}>
      <Avatar who={who} className={cn("game-face-fill", round && "rounded-full")} />
    </span>
  );
}
