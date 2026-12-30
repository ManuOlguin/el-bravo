import type { CSSProperties } from "react";
import { cn, Icon } from "@/src/components/ui";
import { BadgeIcon } from "./BadgeIcon";
import { rankName, TOP_RANK } from "./ranks";
import "./badges.css";

const R = 44;

/**
 * La insignia: el disco tiene el color del rango ganado y el aro se completa hacia el que sigue, pasando de un color al
 * otro. Borde liso y un dibujo adentro: el festón con número es el puesto de una temporada (`Medal`).
 * `progress`: de 0 a 1. Sin él, el aro va vacío: es la de otra persona, o un rango de la escalera.
 */
export function BadgeRing({ iconKey, level, progress = 0, size = 64 }: { iconKey: string | null; level: number; progress?: number; size?: number }) {
  const top = level >= TOP_RANK;
  const p = top ? 1 : Math.min(1, Math.max(0, progress));
  const angle = p * 2 * Math.PI;
  return (
    <span aria-hidden className="badge-ring badge-rank" data-rank={Math.max(0, level)} style={{ width: size, height: size, "--p": p } as CSSProperties}>
      {p > 0 ? <span className="badge-ring-arc" /> : null}
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        {p > 0 && p < 1 ? (
          <>
            <circle className="badge-ring-start" cx="50" cy={50 - R} r="4.5" />
            <circle className="badge-ring-end" cx={(50 + R * Math.sin(angle)).toFixed(2)} cy={(50 - R * Math.cos(angle)).toFixed(2)} r="4.5" />
          </>
        ) : null}
        <circle className="badge-ring-disc" cx="50" cy="50" r="33" />
      </svg>
      <BadgeIcon iconKey={iconKey} size={Math.round(size * 0.38)} className="relative" />
      {top ? <Icon name="sparkle" size={Math.round(size * 0.24)} className="absolute top-0 right-0 text-fg" /> : null}
    </span>
  );
}

/** El mismo avance, en barra. */
export function RankBar({ level, progress }: { level: number; progress: number }) {
  // Con algo hecho, siempre se ve un comienzo.
  const p = level >= TOP_RANK ? 1 : progress > 0 ? Math.min(1, Math.max(0.03, progress)) : 0;
  return <span aria-hidden className="badge-bar badge-rank" data-rank={level} style={{ "--p": p } as CSSProperties} />;
}

/** El nombre del rango, de su color. */
export function RankName({ level, className }: { level: number; className?: string }) {
  return (
    <b className={cn("badge-rank badge-rank-name", className)} data-rank={level}>
      {rankName(level)}
    </b>
  );
}

export function RankPill({ level }: { level: number }) {
  return (
    <b className="badge-rank badge-rank-pill" data-rank={level}>
      {rankName(level)}
    </b>
  );
}
