"use client";
import { useState } from "react";
import { coverClass } from "@/src/components/game";
import { cn, Icon, ListRow, Sheet } from "@/src/components/ui";
import type { UserStats } from "@/src/server/stats";
import type { ActivityDetail } from "./data";
import { formatHours } from "./format";
import { sportFor, times } from "./sport";
import { shortDate } from "./weeks";
import "./stats.css";

type Category = UserStats["byCategory"][number];

/** "¿Qué entrenás?": una ficha por actividad, con el tiempo del período. Al tocarla, tus últimas veces. */
export function ActivityTiles({ categories, details }: { categories: Category[]; details: Record<string, ActivityDetail> }) {
  const [picked, setPicked] = useState<Category | null>(null);
  const recent = picked ? (details[picked.categoryId]?.recent ?? []) : [];
  return (
    <>
      <ul className="flex flex-wrap gap-3 *:flex-1 *:basis-34">
        {categories.map((c) => {
          const { icon, color } = sportFor(details[c.categoryId]?.slug);
          return (
            <li key={c.categoryId}>
              <button type="button" onClick={() => setPicked(c)} className={cn("stats-tile", coverClass[color])}>
                <Icon name={icon} size={88} />
                <span className="block text-ui-sm font-semibold break-words">{c.name}</span>
                <span className="mt-0.5 block font-number text-ui-lg break-words">{formatHours(c.minutes)}</span>
                <span className="stats-tile-soft block text-ui-xs">{times(c.workouts)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <Sheet open={picked !== null} onClose={() => setPicked(null)} title={picked?.name}>
        {picked ? (
          <>
            <p className="text-ui-sm text-fg-muted">
              {times(picked.workouts)} · {formatHours(picked.minutes)}
            </p>
            {recent.length < picked.workouts ? <p className="mt-3 text-ui-xs text-fg-muted">Las últimas {recent.length}</p> : null}
            <ul className="mt-1">
              {recent.map((r) => (
                <ListRow key={r.id} className="px-0" href={`/workout/${r.id}`} title={r.title} detail={`${shortDate(r.date)} · ${formatHours(r.minutes)}`} />
              ))}
            </ul>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
