"use client";

import Link from "next/link";
import { RoutinePoster, RoutineRow, RoutineTile, type RoutineRef } from "@/src/components/game";
import { ListRow, Section, type Who } from "@/src/components/ui";
import { StartGuard, useLiveRoutine, type LiveRoutine } from "@/src/features/routines";
import { formatDuration, type LocalDate } from "@/src/lib/time";
import type { WorkoutToday } from "./queries";
import { RegisterButton } from "./QuickStart";
import { homeReason, posterFacts, rowDetail, tileDetail, type HomeRoutine } from "./routines";
import { TrainedTodayLine } from "./TrainedTodayLine";

const refOf = (r: HomeRoutine): RoutineRef => ({ id: r.id, name: r.name, muscles: r.muscles });
const hrefOf = (r: HomeRoutine) => `/routines/${r.id}`;
const startOf = (r: HomeRoutine) => `/routines/${r.id}/live`;

/** Las reacciones que recibió lo de hoy, en el lugar del botón. */
function Received({ received }: { received: WorkoutToday["received"] }) {
  const more = received.length - 2;
  return (
    <span className="flex max-w-[8rem] shrink-0 flex-wrap justify-end gap-x-2 text-right text-ui-xs">
      <span className="sr-only">Te reaccionaron: </span>
      {received.slice(0, 2).map((x) => (
        <span key={`${x.emoji}${x.name}`}>
          {x.emoji} {x.name}
        </span>
      ))}
      {more > 0 ? <span>y {more} más</span> : null}
    </span>
  );
}

export function RoutinesSection({
  all,
  top,
  workoutsToday,
  friendsToday,
  today,
}: {
  all: HomeRoutine[];
  top: HomeRoutine[];
  workoutsToday: WorkoutToday[];
  friendsToday: Who[];
  today: LocalDate;
}) {
  const found = useLiveRoutine();
  const liveRoutine = all.find((r) => r.id === found?.routineId) ?? null;
  const live = liveRoutine ? found : null;
  const poster = liveRoutine ?? top[0];
  const others = top.filter((r) => r.id !== poster.id).slice(0, 2);

  return (
    <Section
      title="Tus rutinas"
      action={
        <Link href="/routines" className="inline-flex min-h-11 items-center px-1 text-ui-sm font-semibold text-fg-muted">
          Ver todas
        </Link>
      }
    >
      {/* `found` y no `live`: también apaga si la que está en curso ya no está en tu lista. */}
      <StartGuard live={found}>
        <div className="grid grid-cols-1 gap-3">
          {workoutsToday.length === 0 ? (
            <>
              <div data-routine-name={poster.name}>
                <RoutinePoster routine={refOf(poster)} reason={homeReason(poster, live, today)} facts={posterFacts(poster)} href={hrefOf(poster)} startHref={startOf(poster)} />
              </div>
              <TrainedTodayLine friends={friendsToday} />
              {others.length > 0 ? (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3">
                  {others.map((r) => (
                    <div key={r.id} data-routine-name={r.name} className="grid grid-cols-1">
                      <RoutineTile routine={refOf(r)} detail={tileDetail(r, today)} href={hrefOf(r)} startHref={startOf(r)} state={r.lastUsedOn ? "normal" : "never"} />
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            // La que está en curso puede no ser de las tres: acá no hay otro aviso, así que va primera.
            <AfterTraining top={liveRoutine && !top.includes(liveRoutine) ? [liveRoutine, ...top] : top} workoutsToday={workoutsToday} live={live} today={today} />
          )}
          <RegisterButton />
        </div>
      </StartGuard>
    </Section>
  );
}

/** Ya entrenaste hoy: lo hecho y las tres rutinas en filas, sin afiche. */
function AfterTraining({ top, workoutsToday, live, today }: { top: HomeRoutine[]; workoutsToday: WorkoutToday[]; live: LiveRoutine | null; today: LocalDate }) {
  const loose = workoutsToday.filter((w) => !top.some((r) => r.id === w.routineId));
  return (
    <div className="grid grid-cols-1 gap-2">
      {loose.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2">
          {loose.map((w) => (
            <ListRow
              key={w.activityId}
              title={w.title}
              detail={`Hoy, ${formatDuration(w.durationMinutes)}`}
              href={`/workout/${w.activityId}`}
              trailing={w.received.length ? <Received received={w.received} /> : undefined}
              className="rounded-card bg-surface-1 p-3"
            />
          ))}
        </ul>
      ) : null}
      {top.map((r) => {
        const done = workoutsToday.find((w) => w.routineId === r.id); // vienen de la última a la primera
        const inProgress = live?.routineId === r.id;
        return (
          // Una lista por fila: `StartGuard` lee el nombre de un ancestro y `RoutineRow` ya es un `li`.
          <ul key={r.id} data-routine-name={r.name}>
            <RoutineRow
              routine={refOf(r)}
              href={hrefOf(r)}
              startHref={startOf(r)}
              state={done ? "done-today" : r.lastUsedOn ? "normal" : "never"}
              detail={inProgress && live ? `En curso, ${live.setsDone} de ${live.setsTotal} series` : done ? `Hoy, ${formatDuration(done.durationMinutes)}` : rowDetail(r, today)}
              right={!inProgress && done?.received.length ? <Received received={done.received} /> : undefined}
            />
          </ul>
        );
      })}
    </div>
  );
}
