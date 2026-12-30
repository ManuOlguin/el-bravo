"use client";
import { useState } from "react";
import { Card, LinkButton, Sheet } from "@/src/components/ui";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeDetail } from "./BadgeDetail";
import { BadgeGrid } from "./BadgeGrid";
import { BadgeRing, RankBar } from "./BadgeRing";
import { nextBadge, PROFILE_BADGES, profileBadges, stretch } from "./ranks";
import { amount, missingFor } from "./summary";

function firstBadgeLine(b: UserBadgeView): string {
  const missing = missingFor(b);
  if (missing === 1 && b.code === "TODOTERRENO") return "Probá una actividad más y es tuya.";
  return `${missing === 1 ? "Te falta" : "Te faltan"} ${amount(missing, b.unit)}.`;
}

/** Para quien todavía no ganó ninguna: la que tiene más cerca. */
function FirstBadge({ badge, tz, seeAll }: { badge: UserBadgeView; tz: string; seeAll: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Card as="section" title="Tu primera insignia">
      <button type="button" onClick={() => setOpen(true)} className="mt-3 flex w-full flex-wrap items-center gap-4 rounded-key text-left active:bg-fg/10">
        <BadgeRing iconKey={badge.iconKey} level={0} progress={stretch(badge)} size={88} />
        <span className="min-w-[min(9rem,100%)] flex-1">
          <span className="block font-title text-[length:min(var(--text-ui-md),9vw)] break-words">{badge.name}</span>
          <span className="mt-0.5 mb-2.5 block text-ui-sm text-on-tone">{firstBadgeLine(badge)}</span>
          <RankBar level={0} progress={stretch(badge)} />
        </span>
      </button>
      {seeAll}
      <Sheet open={open} onClose={() => setOpen(false)} title={badge.name}>
        <BadgeDetail badge={badge} own tz={tz} />
      </Sheet>
    </Card>
  );
}

/**
 * Las insignias de un perfil: hasta nueve, y el resto en su pantalla (`allHref`).
 * `badges`: en el propio, todas; en el de otra persona, las que ganó. `total`: cuántas hay en el catálogo.
 */
export function BadgesModule({ badges, total, own, tz, allHref }: { badges: UserBadgeView[]; total: number; own: boolean; tz: string; allHref: string }) {
  if (badges.length === 0) return null;
  const earned = badges.filter((b) => b.level > 0).length;
  const seeAll =
    badges.length > PROFILE_BADGES ? (
      <LinkButton href={allHref} variant="secondary" fullWidth className="mt-4">
        Ver las {badges.length}
      </LinkButton>
    ) : null;

  const first = own && earned === 0 ? nextBadge(badges) : null;
  if (first) return <FirstBadge badge={first} tz={tz} seeAll={seeAll} />;
  return (
    <Card as="section" title="Insignias" right={<b className="text-ui-sm text-on-tone">{`${earned} de ${total}`}</b>}>
      <div className="mt-3">
        <BadgeGrid badges={profileBadges(badges)} own={own} tz={tz} />
      </div>
      {seeAll}
    </Card>
  );
}
