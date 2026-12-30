import { coverClass } from "@/src/components/game";
import { cn, Icon } from "@/src/components/ui";
import { sportFor } from "./sport";
import "./stats.css";

/** Lo mismo que `RoutineCover`, para lo que se registró sin rutina: el dibujo de la actividad. */
export function SportCover({ slug, size = 48 }: { slug: string; size?: number }) {
  const { icon, color } = sportFor(slug);
  return (
    <span aria-hidden className={cn("stats-sport rounded-2xl", coverClass[color])} style={{ width: size, height: size }}>
      <Icon name={icon} size={Math.round(size * 0.62)} />
    </span>
  );
}
