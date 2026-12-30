import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, whoName, type Who } from "@/src/components/ui";
import { activityLinkLabel, photoLabel } from "./activity";
import { Face, hasFace } from "./Face";
import { Flame } from "./Flame";

/** Naranja si es constancia, azul si es competencia. */
export type Milestone = { kind: "constancy" | "rivalry"; text: string };

export function MilestoneMark({ kind, text }: Milestone) {
  return (
    <p className="game-milestone text-ui-xs" data-kind={kind}>
      {kind === "rivalry" ? <Icon name="arrow-up" size={18} /> : <Flame size={18} />}
      {text}
    </p>
  );
}

export type ActivityCardProps = {
  who: Who;
  title: string;
  /** Un dibujo antes del título: `CategoryIcon` de W2-2, a 20 px. */
  icon?: ReactNode;
  /** "52 min, hoy 8:10" */
  detail: string;
  /** Solo con una temporada en juego y puntos a la vista. Con 0 no se muestra. */
  points?: number | null;
  /** Nombre de la temporada, debajo de los puntos. */
  pointsLabel?: string;
  /** `count` es el total de fotos. Con `onOpen` la foto se abre entera; sin él abre el entrenamiento. */
  photo?: { src: string; count?: number; onOpen?: () => void };
  milestone?: Milestone;
  /** `ReactionPills` con su estado: lo arma `ReactionBar`. */
  reactions: ReactNode;
  href: string;
  /** Sin él (cuenta eliminada) la cara y el nombre no se tocan. */
  profileHref?: string;
};

/** Un entrenamiento en una lista. El nombre abre el perfil; el resto, el entrenamiento. Tocar la cara es tocar el nombre: no se anuncia aparte. */
export function ActivityCard({ who, title, icon, detail, points, pointsLabel, photo, milestone, reactions, href, profileHref }: ActivityCardProps) {
  const count = photo?.count ?? 1;
  const picture = photo ? (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- fotos de URLs externas (R2), sin optimizador */}
      <img src={photo.src} alt="" loading="lazy" decoding="async" className="game-photo" />
      {count > 1 ? <span className="absolute right-[10px] bottom-[10px] rounded-full bg-bg/85 px-[10px] py-[4px] text-ui-xs font-bold">{count} fotos</span> : null}
    </>
  ) : null;
  return (
    <li className="game-activity relative isolate overflow-hidden rounded-card bg-surface-1">
      <Link href={href} aria-label={activityLinkLabel(title, !!who.you)} className="game-focus-inside absolute inset-0 rounded-card" />
      {photo?.onOpen ? (
        <button type="button" onClick={photo.onOpen} aria-label={photoLabel(who.name, count)} className="game-focus-inside game-above block w-full">
          {picture}
        </button>
      ) : photo ? (
        <div className="pointer-events-none relative">{picture}</div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-[12px] px-[16px] pt-[16px]">
        {profileHref && hasFace(who) ? (
          <Link href={profileHref} aria-hidden tabIndex={-1} className="game-above grid size-[44px] shrink-0 place-items-center">
            <Face who={who} />
          </Link>
        ) : (
          <Face who={who} />
        )}
        <div className="min-w-[6rem] flex-1">
          {profileHref ? (
            <Link href={profileHref} className="game-above -my-[11px] inline-block min-h-[44px] min-w-[44px] py-[11px] text-ui-md font-bold break-words">
              {whoName(who)}
            </Link>
          ) : (
            <span className="block text-ui-md font-bold break-words">{whoName(who)}</span>
          )}
          <p className="flex items-center gap-[6px] text-ui-sm">
            {icon}
            <span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
          </p>
          <p className="text-ui-xs text-fg-muted">{detail}</p>
        </div>
        {points ? (
          <p className="ml-auto flex max-w-[7rem] shrink-0 flex-col items-end gap-[4px] text-right">
            <span className="game-points font-number text-ui-md">+{points}</span>
            {pointsLabel ? <span className="text-ui-xs text-fg-muted">{pointsLabel}</span> : null}
          </p>
        ) : null}
      </div>
      <div className="px-[16px] pb-[12px]">
        {milestone ? <MilestoneMark {...milestone} /> : null}
        <div className="game-above mt-[14px]">{reactions}</div>
      </div>
    </li>
  );
}
