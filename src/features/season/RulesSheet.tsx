"use client";

import { AwardCard } from "@/src/components/game";
import { Card, Icon, Sheet } from "@/src/components/ui";
import { formatSeasonRange } from "./format";
import { POINTS_MODES } from "./points-modes";
import { awardRules, categoryRules, dayNote, dayTable, ruleItems, TIE_NOTE } from "./rules-text";
import type { SeasonSummary } from "./types";

function Fold({ title, right, children }: { title: string; right: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-ui-sm font-bold [&::-webkit-details-marker]:hidden">
        <Icon name="chevron-down" size={20} className="shrink-0 transition-transform group-open:rotate-180" />
        <span className="min-w-0 flex-1">{title}</span>
        <span className="shrink-0 text-ui-xs font-normal text-fg-muted">{right}</span>
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}

/** "¿Cómo se suman?": las reglas de ESTA temporada, en palabras. */
export function RulesSheet({ open, onClose, season, categoryNames }: { open: boolean; onClose(): void; season: SeasonSummary; categoryNames: string[] }) {
  const { counted, excluded, total } = categoryRules(season.categories, categoryNames);
  const awards = awardRules(season.awards);
  const mode = POINTS_MODES.find((m) => m.id === season.pointsVisibility)!;
  const playing = season.status === "active" || season.status === "upcoming";
  return (
    <Sheet open={open} onClose={onClose} title="¿Cómo se suman?">
      <p className="text-ui-sm font-bold break-words">
        {season.name} · {formatSeasonRange(season.startDate, season.endDate)}
      </p>
      {season.description ? <p className="mt-0.5 text-ui-sm break-words whitespace-pre-line text-fg-muted">{season.description}</p> : null}

      {playing ? (
        <Card className="mt-3.5 p-3">
          <p className="text-ui-sm font-bold">Quién ve los puntos: {mode.name}</p>
          <p className="mt-1 text-ui-xs text-fg-muted">
            {mode.detail}
            {mode.id === "all" ? "" : " Al publicar los resultados se ve todo."}
          </p>
        </Card>
      ) : null}

      <ul className="mt-3.5 grid grid-cols-1 gap-2">
        {ruleItems(season.rules, season).map((r) => (
          <Card key={r.title} as="li" tone="blue" className="game-season-low p-3">
            <p className="flex flex-wrap justify-between gap-x-3 text-ui-sm font-bold">
              <span>{r.title}</span>
              <span className="ml-auto text-right font-number">{r.value}</span>
            </p>
            <p className="mt-1 text-ui-xs text-on-tone">{r.note}</p>
          </Card>
        ))}
      </ul>

      <h3 className="mt-4.5 text-ui-sm font-bold">Tu día en puntos</h3>
      <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-1.5">
        {dayTable(season.rules).map((d) => (
          <div key={d.label} className="rounded-2xl bg-well py-2 text-center">
            <dt className="text-ui-xs text-fg-muted">{d.label}</dt>
            <dd className="font-number text-ui-md">{d.points}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-ui-xs text-fg-muted">{dayNote(season.rules)}</p>

      <div className="mt-2.5">
        <Fold title="Qué actividades cuentan" right={`${counted.length} de ${total}`}>
          <ul className="grid grid-cols-1 gap-0.5 rounded-2xl bg-well px-3 py-2">
            {counted.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-x-3 py-1 text-ui-sm">
                <span className="min-w-0 break-words">{c.name}</span>
                {c.weight ? <span className="ml-auto text-ui-xs text-fg-muted">{c.weight}</span> : null}
              </li>
            ))}
          </ul>
          {excluded.length ? <p className="mt-2 text-ui-xs text-fg-muted">No suman: {excluded.join(", ")}.</p> : null}
        </Fold>
        <Fold title="Premios al final" right={String(awards.length)}>
          {awards.length ? (
            <ul className="grid grid-cols-1 gap-3">
              {awards.map((a) => (
                <AwardCard key={a.awardType} award={a} />
              ))}
            </ul>
          ) : (
            <p className="text-ui-sm text-fg-muted">Esta temporada no tiene premios.</p>
          )}
        </Fold>
      </div>

      <p className="mt-3 text-ui-xs text-fg-muted">{TIE_NOTE}</p>
    </Sheet>
  );
}
