import { formatInt } from "@/src/features/stats/format";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeRing, RankBar, RankName, RankPill } from "./BadgeRing";
import { rankDate, rankFloor, stretch, TOP_RANK } from "./ranks";
import { amount, missingFor } from "./summary";

/** Una insignia por dentro: qué cuenta, cuánto llevás y cuándo ganaste cada rango. De otra persona, solo lo ganado. */
export function BadgeDetail({ badge, own, tz }: { badge: UserBadgeView; own: boolean; tz: string }) {
  const { level, iconKey, nextThreshold: next, unit } = badge;
  const left = missingFor(badge);
  const progress = own ? stretch(badge) : 0;
  return (
    <div className="badge-box">
      <div className="flex flex-wrap items-center gap-4">
        <BadgeRing iconKey={iconKey} level={level} progress={progress} size={96} />
        <div className="min-w-[min(9rem,100%)] flex-1">
          <RankPill level={level} />
          <p className="mt-2 text-ui-sm">{badge.description}</p>
        </div>
      </div>
      {own ? (
        <div className="mt-4 rounded-2xl bg-surface-1 p-3.5 text-ui-sm">
          <p className="mb-2.5 font-bold">Llevás {amount(badge.progress, unit)}</p>
          <RankBar level={level} progress={progress} />
          {next === null ? (
            <p className="mt-2">Llegaste al rango más alto.</p>
          ) : (
            <>
              <p className="mt-1.5 flex justify-between gap-2 text-ui-xs text-fg-muted">
                <span>
                  {level > 0 ? <RankName level={level} /> : null} {formatInt(rankFloor(badge))}
                </span>
                <span className="text-right">
                  {formatInt(next)} <RankName level={level + 1} />
                </span>
              </p>
              <p className="mt-2">
                {left === 1 ? "Te falta" : "Te faltan"} <b>{amount(left, unit)}</b> para <RankName level={level + 1} className="text-ui-sm!" />.
              </p>
            </>
          )}
        </div>
      ) : null}
      <ol className="badge-ladder mt-3">
        {badge.levels?.slice(0, TOP_RANK).map((l) => {
          const won = l.level <= level;
          return (
            <li key={l.level} data-now={l.level === level || undefined}>
              <BadgeRing iconKey={iconKey} level={won ? l.level : 0} size={44} />
              <RankName level={l.level} />
              <span>{amount(l.threshold, unit)}</span>
              {won ? <span className="text-fg-muted">{l.achievedAt ? rankDate(l.achievedAt, tz) : "Ganada"}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
