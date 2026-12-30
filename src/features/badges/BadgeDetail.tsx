import { cn, Icon } from "@/src/components/ui";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeMedallion } from "./BadgeCard";
import { amount, levelStatus } from "./summary";
import "./badges.css";

/** El nivel, en rayitas llenas y vacías. */
export function BadgePips({ level, max, className }: { level: number; max: number; className?: string }) {
  return (
    <span role="img" aria-label={level ? `Nivel ${level} de ${max}` : "Todavía no"} className={cn("badge-pips", className)}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} data-done={i < level || undefined} />
      ))}
    </span>
  );
}

/** Una insignia por dentro: qué cuenta, qué pide cada nivel y cuándo se logró. Va dentro de una hoja. */
export function BadgeDetail({ badge, own, tz }: { badge: UserBadgeView; own: boolean; tz: string }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <BadgeMedallion badge={badge} size={88} />
        <div className="min-w-[min(9rem,100%)] flex-1">
          <p className="text-ui-sm">{badge.description}</p>
          <BadgePips level={badge.level} max={badge.maxLevel} className="mt-2" />
          {own ? <p className="mt-1.5 text-ui-sm font-semibold">Llevás {amount(badge.progress, badge.unit)}</p> : null}
        </div>
      </div>
      <ul className="mt-3">
        {badge.levels?.map((l) => {
          const status = levelStatus(badge, l, own, tz);
          return (
            <li key={l.level} className="flex min-h-11 flex-wrap items-center gap-x-3 text-ui-sm">
              <b className="min-w-18">Nivel {l.level}</b>
              <span className="min-w-0 flex-1 text-fg-muted">{amount(l.threshold, badge.unit)}</span>
              {badge.level >= l.level ? (
                <span className="flex items-center gap-1 text-ui-xs font-semibold">
                  {status} <Icon name="check" size={16} />
                </span>
              ) : (
                <span className="text-ui-xs text-fg-muted">{status}</span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
