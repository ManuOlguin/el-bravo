"use client";
import { useState } from "react";
import { coverClass, type CoverColor } from "@/src/components/game";
import { cn, Sheet } from "@/src/components/ui";
import { DEFAULT_TZ } from "@/src/lib/time";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeDetail, BadgePips } from "./BadgeDetail";
import { BadgeIcon } from "./BadgeIcon";
import { levelToneClass, progressLabel, romanLevel } from "./levels";
import "./badges.css";

const COLORS: Record<string, CoverColor> = { dumbbell: "olive", clock: "petrol", leg: "leaf", compass: "sage" };

/** El escudo de una insignia: naranja la constancia, verde lo que entrenaste, gris lo que falta. */
export function BadgeMedallion({ badge, size = 64 }: { badge: Pick<UserBadgeView, "iconKey" | "level" | "progress" | "nextThreshold">; size?: number }) {
  return (
    <span
      aria-hidden
      className={cn(coverClass[COLORS[badge.iconKey ?? ""] ?? "emerald"], "badge-shield bg-none!")}
      data-streak={badge.iconKey === "bolt" || undefined}
      data-missing={badge.level <= 0 || undefined}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <path className="badge-shield-edge" d="M50 8 86 20v28c0 23-15 37-36 45C29 85 14 71 14 48V20z" />
        <path className="badge-shield-face" d="M50 18 77 27v21c0 17-10 28-27 35-17-7-27-18-27-35V27z" />
      </svg>
      <BadgeIcon iconKey={badge.iconKey} size={Math.round(size * 0.44)} className="relative" />
    </span>
  );
}

/** Nombre con el nivel en romanos, coloreado por tono. */
export function BadgeTitle({ name, level, className }: { name: string; level: number; className?: string }) {
  return (
    <span className={className}>
      {name}
      {level > 0 && <span className={cn("ml-1 font-extrabold", levelToneClass(level))}>{romanLevel(level)}</span>}
    </span>
  );
}

export function BadgeCard({ badge, timezone = DEFAULT_TZ }: { badge: UserBadgeView; timezone?: string }) {
  const [open, setOpen] = useState(false);
  const locked = badge.level <= 0;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${badge.name}${locked ? ", todavía no" : `, nivel ${badge.level}`}`}
        className="flex w-full min-w-0 flex-col items-center gap-1 rounded-key py-1 text-center active:bg-fg/10"
      >
        <BadgeMedallion badge={badge} size={68} />
        <span className="w-full text-ui-xs font-semibold break-words">{badge.name}</span>
        <BadgePips level={badge.level} max={badge.maxLevel} />
        <span className="text-ui-xs text-on-tone">{progressLabel(badge)}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={badge.name}>
        <BadgeDetail badge={badge} own tz={timezone} />
      </Sheet>
    </>
  );
}
