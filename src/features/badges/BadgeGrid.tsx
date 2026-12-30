"use client";
import { useState } from "react";
import { Sheet } from "@/src/components/ui";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeDetail } from "./BadgeDetail";
import { BadgeRing } from "./BadgeRing";
import { nameParts, rankName, stretch } from "./ranks";
import "./badges.css";

function BadgeName({ name }: { name: string }) {
  const { glued, rest } = nameParts(name);
  return (
    <span className="badge-name">
      {glued ? <span>{glued}</span> : null}
      {glued && rest ? " " : null}
      {rest}
    </span>
  );
}

/** Las insignias en el orden en que llegan. Al tocar una se abre su detalle. */
export function BadgeGrid({ badges, own, tz }: { badges: UserBadgeView[]; own: boolean; tz: string }) {
  const [picked, setPicked] = useState<UserBadgeView | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="badge-box">
      <ul className="badge-grid">
        {badges.map((b) => (
          <li key={b.code} className="min-w-0">
            <button
              type="button"
              aria-label={`${b.name}, ${b.level > 0 ? rankName(b.level) : "sin ganar"}`}
              data-off={b.level <= 0 || undefined}
              className="badge-tile rounded-key active:bg-fg/10"
              onClick={() => {
                setPicked(b);
                setOpen(true);
              }}
            >
              <BadgeRing iconKey={b.iconKey} level={b.level} progress={own ? stretch(b) : 0} />
              <BadgeName name={b.name} />
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={open} onClose={() => setOpen(false)} title={picked?.name ?? ""}>
        {picked ? <BadgeDetail badge={picked} own={own} tz={tz} /> : null}
      </Sheet>
    </div>
  );
}
