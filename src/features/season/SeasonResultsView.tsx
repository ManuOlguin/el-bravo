"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AwardCard, Podium, StandingRow } from "@/src/components/game";
import { Button, Card, LinkButton, PageHeader, Section, Segmented, Skeleton } from "@/src/components/ui";
import { DisqualifySheet } from "@/src/features/group/DisqualifySheet";
import { InactiveRows } from "@/src/features/group/InactiveRows";
import { useLeaveTo } from "@/src/lib/nav/back";
import { isGroupOwner } from "@/src/server/groups/permissions";
import { METRICS, metricUnit, rowsBy, type BoardRow, type Metric } from "./board";
import { GroupNumbers } from "./GroupNumbers";
import { PersonSheet } from "./PersonSheet";
import type { SeasonPageData } from "./results-data";
import { wasRevealed } from "./delivery/revealed";
import { awardProps, podiumEntries } from "./results-view";
import { RulesSheet } from "./RulesSheet";
import { ReopenSeasonDialog } from "./season-dialogs";
import { pointActions } from "./touchable";

const NUMBER = new Intl.NumberFormat("es-AR");

/**
 * Los resultados de una temporada terminada: podio, tabla que se ordena, premios y números del grupo.
 * Con `preview` no dibuja `PageHeader` ni la entrega: la cabecera la pone la página que la muestra.
 */
export function SeasonResultsView({ data, preview = false }: { data: SeasonPageData; preview?: boolean }) {
  const { season, group, board } = data;
  const leaveTo = useLeaveTo();
  const [ready, setReady] = useState(preview);
  const delivery = `/group/${group.id}/season/${season.id}/delivery`;
  // La primera vez se pasa por la entrega.
  useEffect(() => {
    if (preview) return;
    if (wasRevealed(season.id)) setReady(true); // eslint-disable-line react-hooks/set-state-in-effect -- lectura única de localStorage al montar
    else leaveTo(delivery);
  }, [preview, season.id, delivery, leaveTo]);

  if (!board) return null;
  return (
    <>
      {preview ? null : <PageHeader title={season.name} detail={`${group.name} · terminó`} parent={`/group/${group.id}`} />}
      {ready ? <Results data={data} board={board} preview={preview} delivery={delivery} /> : <Skeleton className="h-96 w-full rounded-card" />}
    </>
  );
}

function Results({ data, board, preview, delivery }: { data: SeasonPageData; board: NonNullable<SeasonPageData["board"]>; preview: boolean; delivery: string }) {
  const { season } = data;
  const [metric, setMetric] = useState<Metric>("points");
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"rules" | "reopen" | null>(null);
  const [changing, setChanging] = useState<{ mode: "disqualify" | "undo"; row: BoardRow } | null>(null);
  const close = () => setSheet(null);
  const { annul, restore } = pointActions(data.group, { userId: data.viewer.id, role: data.viewer.role }, board, { published: data.canSeeResults });
  const change = (mode: "disqualify" | "undo") => (row: BoardRow) => {
    setPicked(null);
    setChanging({ mode, row });
  };
  const person = [...board.rows, ...board.inactive].find((r) => r.userId === picked) ?? null;
  const podium = podiumEntries(board);
  const { group, viewer } = data;
  const router = useRouter();
  const rows = rowsBy(board.rows, metric);
  // Antes de cerrarla los premios no están calculados: mostrarlos diría "Sin ganador".
  const awards = season.status === "finalized" ? data.awards : [];
  return (
    <div className="grid grid-cols-1 gap-4">
      {podium.length ? (
        <Card as="section" tone="blue" title="El podio" className="pb-0">
          <div className="mt-3">
            <Podium entries={podium} weeklyGoal={season.weeklyGoal} onSelect={setPicked} />
          </div>
        </Card>
      ) : null}
      {preview ? null : (
        <LinkButton href={delivery} variant="secondary" fullWidth>
          Ver la entrega de nuevo
        </LinkButton>
      )}

      <section aria-label="Tabla final">
        <h2 className="sr-only">Tabla final</h2>
        <Segmented<Metric> label="Ordenar la tabla por" options={METRICS} value={metric} onChange={setMetric} className="gap-1.5 [&>button]:min-w-11 [&>button]:grow [&>button]:px-1.5" />
        {rows.length ? (
          <ol start={metric === "points" ? podium.length + 1 : 1} className="mt-2.5 grid grid-cols-1 gap-2">
            {rows.map(({ row, rank, value }) => (
              <StandingRow
                key={row.userId}
                row={{ ...row, rank }}
                weeklyGoal={season.weeklyGoal}
                hideWeek
                marks={row.weeks.map((w) => w.state)}
                medals={metric === "points"}
                value={metric === "points" || value === null ? undefined : { amount: NUMBER.format(value), label: metricUnit(metric, value) }}
                caption={metric === "points" || value === null ? undefined : metricUnit(metric, value)}
                onSelect={() => setPicked(row.userId)}
              />
            ))}
          </ol>
        ) : null}
        {/* Ordenada por otro dato, quien ya no compite no tiene lugar. */}
        {metric === "points" ? <InactiveRows rows={board.inactive} restorable={restore} onRestore={change("undo")} annullable={annul} onPick={setPicked} /> : null}
      </section>

      {awards.length ? (
        <Section title="Premios">
          <Card>
            <ul className="grid grid-cols-1 gap-4">
              {awards.map((a) => (
                <AwardCard key={a.awardType} {...awardProps(a)} />
              ))}
            </ul>
          </Card>
        </Section>
      ) : null}

      {data.stats ? (
        <Section title="La temporada en números">
          <GroupNumbers stats={data.stats} />
        </Section>
      ) : null}

      <div className="grid grid-cols-1 gap-1">
        {!preview && viewer.role === "admin" ? (
          <Button variant="secondary" fullWidth className="mb-1" onClick={() => router.push(`/group/${group.id}/season/${season.id}/pdf`)}>
            Descargar los resultados en PDF
          </Button>
        ) : null}
        <Button variant="plain" fullWidth onClick={() => setSheet("rules")}>
          ¿Cómo se sumaron los puntos?
        </Button>
        {!preview && isGroupOwner(group, viewer.id) ? (
          <Button variant="plain" fullWidth className="text-danger" onClick={() => setSheet("reopen")}>
            Reabrir la temporada
          </Button>
        ) : null}
      </div>

      <PersonSheet row={person} onClose={() => setPicked(null)} average={data.average} season={season} ended onAnnul={person && annul.includes(person.userId) ? change("disqualify") : undefined} />
      {changing ? (
        <DisqualifySheet mode={changing.mode} seasonId={season.id} seasonName={season.name} person={{ userId: changing.row.userId, name: changing.row.who.name }} open onClose={() => setChanging(null)} />
      ) : null}
      <RulesSheet open={sheet === "rules"} onClose={close} season={season} categoryNames={data.categoryNames} />
      <ReopenSeasonDialog open={sheet === "reopen"} onClose={close} seasonId={season.id} groupId={group.id} endPassed={season.endDate < data.today} />
    </div>
  );
}
