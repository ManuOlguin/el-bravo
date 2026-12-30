import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeGrid } from "./BadgeGrid";
import { RankName } from "./BadgeRing";
import { byRank } from "./ranks";
import "./badges.css";

/** Todas en una sola lista, de mayor a menor rango: ni por familia ni por estado. */
export function BadgesScreen({ badges, own, tz }: { badges: UserBadgeView[]; own: boolean; tz: string }) {
  return (
    <div className="badge-box">
      <ul className="badge-tally mb-5">
        {[4, 3, 2, 1].map((level) => (
          <li key={level} className="flex flex-col items-center gap-0.5 rounded-2xl bg-surface-1 px-1 py-2.5">
            <span aria-hidden className="badge-dot badge-rank" data-rank={level} />
            <b className="font-number text-ui-md">{badges.filter((b) => b.level === level).length}</b>
            <RankName level={level} />
          </li>
        ))}
      </ul>
      <BadgeGrid badges={byRank(badges)} own={own} tz={tz} />
    </div>
  );
}
