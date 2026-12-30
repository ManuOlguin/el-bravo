"use client";

import { WeekTicks } from "@/src/components/game";
import { Avatar, Button, Icon, LinkButton, Sheet } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { weekTarget } from "@/src/server/scoring/compute";
import { averagePhrase, ordinal, type BoardRow, type WeekCell } from "./board";
import { formatSeasonRange, weekEnd } from "./format";
import type { SeasonSummary } from "./types";

type Goal = Pick<SeasonSummary, "weeklyGoal" | "startDate" | "endDate">;

const NUMBER = new Intl.NumberFormat("es-AR");
const STATE = { met: "Cumplió", current: "En curso", missed: "No llegó", future: "" } as const;

function WeekLine({ week, goal }: { week: WeekCell; goal: number }) {
  return (
    <li className="flex min-h-9 flex-wrap items-center gap-x-2.5">
      <span className="min-w-[8rem] flex-1 text-ui-sm">{formatSeasonRange(week.weekKey, weekEnd(week.weekKey))}</span>
      {week.days === null ? null : <WeekTicks days={week.days} of={goal} />}
      <span className="flex min-w-[5rem] items-center justify-end gap-1 text-ui-xs font-semibold">
        {week.state === "met" ? <Icon name="check" size={14} className="shrink-0" /> : null}
        {STATE[week.state]}
      </span>
    </li>
  );
}

/** Los números de una persona en la temporada. Lo que el modo tapa ya viene en null: no se dibuja. `onAnnul`: si quien mira puede anularle los puntos. */
export function PersonSheet({ row, onClose, average, season, ended, onAnnul }: { row: BoardRow | null; onClose(): void; average: number | null; season: Goal; ended: boolean; onAnnul?(row: BoardRow): void }) {
  return (
    <Sheet open={!!row} onClose={onClose} title={row ? (row.who.you ? "Tus números" : row.who.name) : undefined}>
      {row ? <Numbers row={row} average={average} season={season} ended={ended} /> : null}
      {row && onAnnul ? (
        <Button variant="plain" fullWidth className="mt-1 text-danger" onClick={() => onAnnul(row)}>
          Anular sus puntos
        </Button>
      ) : null}
    </Sheet>
  );
}

function Numbers({ row, average, season, ended }: { row: BoardRow; average: number | null; season: Goal; ended: boolean }) {
  const { who, rank, points, stats, totalDays, weeks } = row;
  const started = weeks.filter((w) => w.state !== "future");
  const place = [rank === null ? null : ordinal(rank), points === null ? null : plural(points, "punto", "puntos")].filter(Boolean).join(", con ");
  const cells = stats
    ? ([
        [totalDays, totalDays === 1 ? "día entrenado" : "días entrenados"],
        [stats.weeksGoalMet, stats.weeksGoalMet === 1 ? "semana cumplida" : "semanas cumplidas"],
        ended ? [stats.bestStreak, "de mejor racha"] : [stats.currentStreak, "de racha"],
        [stats.minutes, "minutos"],
      ] as [number | null, string][])
    : [];
  return (
    <>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex">
          <Avatar who={who} size="lg" />
        </span>
        {place ? <p className="min-w-0 flex-1 text-ui-sm font-semibold">{place}</p> : null}
      </div>
      {cells.length ? (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2">
          {cells.map(([value, label]) =>
            value === null ? null : (
              <div key={label} className="flex flex-col-reverse rounded-2xl bg-well px-3 py-2">
                <dt className="text-ui-xs text-fg-muted">{label}</dt>
                <dd className="font-number text-ui-lg">{NUMBER.format(value)}</dd>
              </div>
            )
          )}
        </dl>
      ) : null}
      {who.you && points !== null && average !== null ? <p className="mt-2.5 text-ui-sm">{averagePhrase(points, average)}</p> : null}
      {started.length ? (
        <>
          <h3 className="mt-4 text-ui-sm font-bold">Semana por semana</h3>
          <ol className="mt-1 grid grid-cols-1 gap-1">
            {started.map((w) => (
              <WeekLine key={w.weekKey} week={w} goal={weekTarget(season, w.weekKey)} />
            ))}
          </ol>
        </>
      ) : null}
      {row.hasProfile ? (
        <LinkButton href={`/u/${row.userId}`} variant="secondary" fullWidth className="mt-4">
          {who.you ? "Ver tu perfil" : "Ver su perfil"}
        </LinkButton>
      ) : null}
    </>
  );
}
