"use client";

import { useState } from "react";
import { SeasonModule } from "@/src/components/game";
import { Button, Card, LinkButton, Medal } from "@/src/components/ui";
import { weekTarget } from "@/src/server/scoring/compute";
import { isBlind } from "@/src/features/season/blind";
import { ClosingModule } from "@/src/features/season/ClosingModule";
import { countdown, ordinal, seasonWeek, type BoardRow } from "@/src/features/season/board";
import { formatSeasonRange, startsInLabel } from "@/src/features/season/format";
import { PersonSheet } from "@/src/features/season/PersonSheet";
import { RulesSheet } from "@/src/features/season/RulesSheet";
import { SeasonBoardView } from "@/src/features/season/SeasonBoardView";
import { StandingsSheet } from "@/src/features/season/StandingsSheet";
import { pointActions } from "@/src/features/season/touchable";
import { winnersTitle } from "@/src/features/season/winners";
import type { SeasonSummary } from "@/src/features/season/types";
import { personName } from "@/src/lib/person";
import { plural } from "@/src/lib/plural";
import { formatLocalDate, weekKeyOfLocalDate } from "@/src/lib/time";
import { DisqualifySheet } from "./DisqualifySheet";
import { InactiveRows } from "./InactiveRows";
import type { GroupPageData } from "./page-data";
import { panelState } from "./panel-state";
import { WeekAccountSheet } from "./WeekAccountSheet";

type Props = Pick<GroupPageData, "group" | "viewer" | "today" | "current" | "upcoming" | "published" | "board" | "average" | "categoryNames" | "myWeek">;

/** La temporada, adentro de la página del grupo: en juego, terminada sin publicar, por empezar, publicada o ninguna. */
export function SeasonPanel(props: Props) {
  const state = panelState(props.current, props.upcoming, props.published);
  switch (state.kind) {
    case "in-play":
    case "unpublished":
      return (
        <div className="grid grid-cols-1 gap-3">
          {state.kind === "in-play" ? <InPlay {...props} current={state.season} /> : <Unpublished {...props} current={state.season} />}
          {state.next ? <Upcoming {...props} upcoming={state.next} small /> : null}
        </div>
      );
    case "upcoming":
      return <Upcoming {...props} upcoming={state.season} />;
    case "published":
      return <Published {...props} published={state.season} />;
    case "none":
      return <NoSeason {...props} />;
  }
}

function InPlay({ group, viewer, today, current, board, average, categoryNames, myWeek }: Props & { current: SeasonSummary }) {
  const [sheet, setSheet] = useState<"standings" | "week" | "rules" | null>(null);
  // Va encima de la lista: al cerrarla se vuelve a donde estabas.
  const [picked, setPicked] = useState<string | null>(null);
  const [changing, setChanging] = useState<{ mode: "disqualify" | "undo"; row: BoardRow } | null>(null);
  const { annul, restore } = pointActions(group, { userId: viewer.id, role: viewer.role }, board, { published: false, live: true });
  const close = () => setSheet(null);
  const change = (mode: "disqualify" | "undo") => (row: BoardRow) => {
    close();
    setPicked(null);
    setChanging({ mode, row });
  };
  const inactive = { restorable: restore, onRestore: change("undo"), annullable: annul };
  const person = [...(board?.rows ?? []), ...(board?.inactive ?? [])].find((r) => r.userId === picked) ?? null;
  const left = countdown(today, current.endDate, board !== null && isBlind(board));
  const total = board?.rows.length ?? 0;
  return (
    <div className="grid grid-cols-1 gap-3">
      <Card as="section" tone="blue" label={current.name}>
        <div className="flex flex-wrap items-start justify-between gap-x-3">
          <div className="min-w-[min(100%,7.5rem)] flex-1">
            <h2 className="font-title text-ui-md break-words">{current.name}</h2>
            <p className="text-ui-sm text-on-tone">{seasonWeek(today, current.startDate, current.endDate)}</p>
            <p className="text-ui-xs text-on-tone">{formatSeasonRange(current.startDate, current.endDate)}</p>
          </div>
          <p className="ml-auto flex flex-col text-right">
            {left.value ? <span className="font-number text-ui-lg">{left.value} </span> : null}
            <span className={left.value ? "mt-0.5 text-ui-xs text-on-tone" : "text-ui-sm font-bold"}>{left.label}</span>
          </p>
        </div>
        {board ? <SeasonBoardView board={board} goal={weekTarget(current, weekKeyOfLocalDate(today))} onSelectMe={() => setPicked(viewer.id)} /> : null}
        {board ? <InactiveRows rows={board.inactive} onPick={setPicked} {...inactive} /> : null}
        {total ? (
          <Button variant="secondary" fullWidth className="mt-2.5" onClick={() => setSheet("standings")}>
            {total === 1 ? "Ver la tabla" : `Ver los ${total}`}
          </Button>
        ) : null}
        {myWeek ? (
          <Button variant="plain" size="sm" fullWidth className="mt-2 font-normal" onClick={() => setSheet("week")}>
            <span>
              {plural(myWeek.points, "punto", "puntos")} esta semana · <b className="text-fg">Ver cuenta</b>
            </span>
          </Button>
        ) : null}
        <Button variant="plain" size="sm" fullWidth className="-mb-2" onClick={() => setSheet("rules")}>
          ¿Cómo se suman?
        </Button>
      </Card>

      {board ? <StandingsSheet open={sheet === "standings"} onClose={close} board={board} onPick={setPicked} {...inactive} /> : null}
      <PersonSheet row={person} onClose={() => setPicked(null)} average={average} season={current} ended={false} onAnnul={person && annul.includes(person.userId) ? change("disqualify") : undefined} />
      {myWeek ? <WeekAccountSheet open={sheet === "week"} onClose={close} week={myWeek} today={today} weeksMet={board?.me?.stats?.weeksGoalMet ?? 0} /> : null}
      <RulesSheet open={sheet === "rules"} onClose={close} season={current} categoryNames={categoryNames} />
      {changing ? (
        <DisqualifySheet mode={changing.mode} seasonId={current.id} seasonName={current.name} person={{ userId: changing.row.userId, name: changing.row.who.name }} open onClose={() => setChanging(null)} />
      ) : null}
    </div>
  );
}

function Unpublished({ group, viewer, current }: Props & { current: SeasonSummary }) {
  const admins = group.members.filter((m) => m.role === "admin");
  const publisherName = admins.length === 1 ? personName({ id: admins[0].userId, name: admins[0].name }) : null;
  return <ClosingModule groupId={group.id} seasonId={current.id} seasonName={current.name} isAdmin={viewer.role === "admin"} publisherName={publisherName} opened={current.resultsOpenedAt !== null} />;
}

/** `small`: debajo de la actual. El botón principal de la pantalla es de la de arriba. */
function Upcoming({ today, upcoming, categoryNames, small }: Props & { upcoming: SeasonSummary; small?: boolean }) {
  const [rules, setRules] = useState(false);
  const size = small ? "sm" : undefined;
  return (
    <div>
      <SeasonModule
        state="upcoming"
        season={upcoming.name}
        joined
        dates={`${formatLocalDate(upcoming.startDate)} al ${formatLocalDate(upcoming.endDate)}`}
        startsIn={startsInLabel(today, upcoming.startDate)}
        startDate={formatLocalDate(upcoming.startDate)}
        action={
          <Button variant="plain" size={size} fullWidth aria-label={small ? `¿Cómo se suman? ${upcoming.name}` : undefined} onClick={() => setRules(true)}>
            ¿Cómo se suman?
          </Button>
        }
      />
      <RulesSheet open={rules} onClose={() => setRules(false)} season={upcoming} categoryNames={categoryNames} />
    </div>
  );
}

function Published({ group, viewer, published, board }: Props & { published: NonNullable<Props["published"]> }) {
  const title = winnersTitle(published.winners);
  const me = board?.me;
  return (
    <Card as="section" tone="blue" label={published.name}>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden className="flex">
          <Medal rank={title ? 1 : 0} size={52} />
        </span>
        <div className="min-w-[min(100%,10rem)] flex-1">
          <h2 className="font-title text-ui-md break-words">{title ?? `${published.name} terminó`}</h2>
          <p className="text-ui-sm text-on-tone">{title ? `${published.name} terminó` : "Nadie sumó puntos"}</p>
        </div>
      </div>
      {title && me?.rank && me.points !== null ? (
        <p className="mt-3 text-ui-sm font-semibold">
          Vos: {ordinal(me.rank)}, con {plural(me.points, "punto", "puntos")}
        </p>
      ) : null}
      <LinkButton href={`/group/${group.id}/season/${published.id}`} variant="secondary" fullWidth className="mt-3.5">
        Ver la tabla final
      </LinkButton>
      {viewer.role === "admin" ? (
        <LinkButton href={`/group/${group.id}/season/new`} fullWidth className="mt-2.5">
          Crear temporada
        </LinkButton>
      ) : null}
    </Card>
  );
}

function NoSeason({ group, viewer }: Props) {
  const isAdmin = viewer.role === "admin";
  return (
    <Card as="section" tone="blue" label="Sin temporada" className="game-season-low">
      <div className="flex flex-wrap items-center gap-3">
        <Medal rank={0} size={52} />
        <div className="min-w-[min(100%,10rem)] flex-1">
          <h2 className="font-title text-ui-md">No hay ninguna temporada en juego</h2>
          <p className="text-ui-sm text-on-tone">{isAdmin ? "Armá una para que empiece la competencia." : "Cuando un admin cree una temporada, aparece acá."}</p>
        </div>
      </div>
      {isAdmin ? (
        <LinkButton href={`/group/${group.id}/season/new`} size="lg" fullWidth className="mt-3.5">
          Crear temporada
        </LinkButton>
      ) : null}
    </Card>
  );
}
