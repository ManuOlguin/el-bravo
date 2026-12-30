"use client";
import { useState } from "react";
import { Button, Card, ProgressBar, Sheet } from "@/src/components/ui";
import { formatInt } from "@/src/features/stats/format";
import type { UserBadgeView } from "@/src/server/badges/types";
import { BadgeMedallion } from "./BadgeCard";
import { BadgeDetail, BadgePips } from "./BadgeDetail";
import { ringFraction } from "./levels";
import { amount, closestBadge, earnedFirst, missingFor } from "./summary";

const SHOWN = 6;

const progress = (b: UserBadgeView) =>
  b.nextThreshold === null ? amount(b.progress, b.unit) : `${formatInt(b.progress)} de ${amount(b.nextThreshold, b.unit)}`;

function firstBadgeLine(b: UserBadgeView): string {
  const missing = missingFor(b);
  if (missing === 1 && b.code === "TODOTERRENO") return "Probá una actividad más y es tuya.";
  return `${missing === 1 ? "Te falta" : "Te faltan"} ${amount(missing, b.unit)}.`;
}

/** Las insignias de un perfil: las ganadas, la más cercana y, en la hoja, todas. De otra persona, solo lo que ganó. */
export function BadgesModule({ badges, own, tz }: { badges: UserBadgeView[]; own: boolean; tz: string }) {
  const [view, setView] = useState<"all" | UserBadgeView | null>(null);
  const [fromAll, setFromAll] = useState(false);
  const listed = own ? earnedFirst(badges) : earnedFirst(badges).filter((b) => b.level > 0);
  if (listed.length === 0) return null;

  const earned = listed.filter((b) => b.level > 0);
  const closest = own ? closestBadge(badges) : null;
  const shown = earned.filter((b) => b.code !== closest?.code).slice(0, SHOWN);
  const one = view !== null && view !== "all" ? view : null;
  const openOne = (b: UserBadgeView, inside: boolean) => {
    setFromAll(inside);
    setView(b);
  };

  const seeAll = (
    <Button variant="plain" size="sm" className="-mr-2" onClick={() => setView("all")}>
      Ver las {listed.length}
    </Button>
  );

  return (
    <>
      {own && earned.length === 0 && closest ? (
        <Card as="section" title="Tu primera insignia" right={seeAll}>
          <button type="button" onClick={() => openOne(closest, false)} className="mt-3 flex w-full flex-wrap items-center gap-4 rounded-key text-left active:bg-fg/10">
            <BadgeMedallion badge={{ ...closest, level: 1 }} size={88} />
            <span className="min-w-[min(9rem,100%)] flex-1">
              <span className="block font-title text-[length:min(var(--text-ui-md),9vw)] break-words">{closest.name}</span>
              <span className="mt-0.5 mb-2.5 block text-ui-sm text-on-tone">{firstBadgeLine(closest)}</span>
              <span aria-hidden className="block">
                <ProgressBar value={ringFraction(closest)} tone="orange" />
              </span>
              <span className="mt-1.5 block text-ui-xs font-semibold">{progress(closest)}</span>
            </span>
          </button>
        </Card>
      ) : (
        <Card
          as="section"
          title="Insignias"
          right={own || listed.length > SHOWN ? seeAll : null}
        >
          <p className="text-ui-sm text-on-tone">{own ? "Tenés" : "Tiene"} {earned.length}</p>
          {shown.length ? (
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(4.5rem,100%),1fr))] gap-x-1 gap-y-2">
              {shown.map((b) => (
                <li key={b.code}>
                  <button type="button" onClick={() => openOne(b, false)} className="flex w-full flex-col items-center gap-1 rounded-key py-1 text-center active:bg-fg/10">
                    <BadgeMedallion badge={b} size={60} />
                    <span className="-mx-1 w-[calc(100%+0.5rem)] text-ui-xs font-semibold break-words">{b.name}</span>
                    <BadgePips level={b.level} max={b.maxLevel} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {closest ? (
            <button type="button" onClick={() => openOne(closest, false)} className="mt-3 flex min-h-15 w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-key text-left active:bg-fg/10">
              <BadgeMedallion badge={closest} size={60} />
              <span className="min-w-[min(9rem,100%)] flex-1">
                <span className="block text-ui-sm">
                  <b>{closest.name}</b>, a {amount(missingFor(closest), closest.unit)} del nivel {closest.level + 1}
                </span>
                <span aria-hidden className="mt-1.5 block">
                  <ProgressBar value={ringFraction(closest)} tone="orange" />
                </span>
              </span>
            </button>
          ) : null}
        </Card>
      )}

      <Sheet open={view !== null} onClose={() => setView(null)} title={one ? one.name : own ? "Tus insignias" : "Insignias"}>
        {one ? (
          <>
            <BadgeDetail badge={one} own={own} tz={tz} />
            {fromAll ? (
              <Button variant="secondary" fullWidth className="mt-4" onClick={() => setView("all")}>
                Ver todas
              </Button>
            ) : null}
          </>
        ) : (
          <ul className="grid gap-3">
            {listed.map((b) => (
              <li key={b.code}>
                <button type="button" onClick={() => openOne(b, true)} className="flex min-h-18 w-full flex-wrap items-center gap-x-4 rounded-key text-left active:bg-fg/10">
                  <BadgeMedallion badge={b} size={64} />
                  <span className="min-w-[min(9rem,100%)] flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-x-2">
                      <b className="text-ui-md">{b.name}</b>
                      <BadgePips level={b.level} max={b.maxLevel} />
                    </span>
                    <span className="block text-ui-sm text-fg-muted">{b.description}</span>
                    {own ? <span className="block text-ui-sm font-semibold">{progress(b)}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}
