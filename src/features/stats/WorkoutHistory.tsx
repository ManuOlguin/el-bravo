"use client";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { RoutineCover } from "@/src/components/game";
import { Button, Card, Icon, ListRow, Pill, Section, Spinner, cn } from "@/src/components/ui";
import { addDays, formatDuration, localDateOf, localTimeOf, weekKeyOf, type LocalDate, type WeekKey } from "@/src/lib/time";
import type { DateRange } from "@/src/server/stats";
import type { HistoryItem } from "@/src/server/stats/history";
import { monthOfWeek, monthTitle, monthTotal, shortDay, type Month } from "./calendar";
import { formatInt, formatKg } from "./format";
import { SportCover } from "./SportCover";
import { SHOW_WEEK, useMonthHistory } from "./useMonthHistory";
import { WorkoutCalendar } from "./WorkoutCalendar";
import { didNotScore, type GoalWeek } from "./weeks";

function dayLabel(date: LocalDate, today: LocalDate): string {
  if (date === today) return "hoy";
  if (date === addDays(today, -1)) return "ayer";
  return shortDay(date);
}

/** Lo que haya de series, kilos y foto. */
const extrasLine = (i: HistoryItem) =>
  [i.sets ? `${i.sets} ${i.sets === 1 ? "serie" : "series"}` : null, i.volumeKg ? formatKg(i.volumeKg) : null, i.thumbUrl ? "con foto" : null].filter(Boolean).join(" · ");

function HistoryRow({ item, tz, today }: { item: HistoryItem; tz: string; today: LocalDate }) {
  const extras = extrasLine(item);
  return (
    <ListRow
      className="px-0"
      href={`/workout/${item.id}`}
      leading={
        item.routine ? (
          <RoutineCover routine={item.routine} size={48} />
        ) : (
          <SportCover slug={item.categorySlug} />
        )
      }
      title={item.routine?.name ?? item.categoryName}
      detail={
        <>
          <span className="block">
            {dayLabel(localDateOf(item.startedAt, tz), today)}, {localTimeOf(item.startedAt, tz)} · {formatDuration(item.durationMinutes)}
          </span>
          {extras ? <span className="block">{extras}</span> : null}
          {didNotScore(item.points) ? <Pill className="mt-1">No sumó</Pill> : null}
        </>
      }
    />
  );
}

const howMany = (n: number) => `${formatInt(n)} ${n === 1 ? "entrenamiento" : "entrenamientos"}`;

/** Tus entrenamientos: el mes y, abajo, los de ese mes o los de un día. Los puntos no van acá: un mismo entrenamiento suma distinto en cada temporada. */
export function WorkoutHistory({
  initial,
  tz,
  weeks,
  today,
  total,
  trainedDays,
  period = null,
}: {
  /** El mes que trajo el servidor. */
  initial: { month: Month; items: HistoryItem[] };
  tz: string;
  weeks: GoalWeek[];
  today: LocalDate;
  total: number;
  /** Cuántos entrenamientos tuvo cada día: de siempre, o del período. */
  trainedDays: Record<LocalDate, number>;
  /** Si está, el historial es solo de esas fechas. */
  period?: DateRange | null;
}) {
  const { day, month, items: loaded, failed, retry, showMonth, pickDay } = useMonthHistory(initial, trainedDays, period?.to ?? today);
  const calendar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** La semana que pidió "Semana por semana", hasta mostrarla. */
  const target = useRef<WeekKey | null>(null);
  const dayOf = (i: HistoryItem) => localDateOf(i.startedAt, tz);
  // El mes llega entero: de los de las puntas quedan los días del período.
  const items = useMemo(
    () => (period && loaded ? loaded.filter((i) => ((d) => d >= period.from && d <= period.to)(localDateOf(i.startedAt, tz))) : loaded),
    [loaded, period, tz]
  );
  const shown = day ? (items?.filter((i) => dayOf(i) === day) ?? null) : items;
  const count = day ? (trainedDays[day] ?? 0) : monthTotal(trainedDays, month);

  const reveal = useEffectEvent(() => {
    const at = target.current && items ? items.findIndex((i) => weekKeyOf(i.startedAt, tz) === target.current) : -1;
    if (at < 0) return;
    target.current = null;
    const row = list.current?.querySelectorAll<HTMLElement>("li > a")[at];
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  });
  const show = useEffectEvent((weekKey: WeekKey) => {
    target.current = weekKey;
    showMonth(monthOfWeek(trainedDays, weekKey));
    // Si ya estaba en pantalla no se dibuja nada nuevo.
    requestAnimationFrame(() => reveal());
  });
  useEffect(() => {
    const onShow = (e: Event) => show((e as CustomEvent<WeekKey>).detail);
    window.addEventListener(SHOW_WEEK, onShow);
    return () => window.removeEventListener(SHOW_WEEK, onShow);
  }, []);
  // Después de dibujar el mes que faltaba.
  useEffect(() => reveal(), [items]);

  /** La etiqueta desaparece: el foco vuelve al día, o al mes si ese día no está a la vista. */
  function showAll() {
    const button = calendar.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? calendar.current;
    pickDay(null);
    button?.focus({ preventScroll: true });
  }

  return (
    <div id="history">
      <Section title="Historial" className="[&>div:first-child]:flex-wrap" action={<p className="text-ui-sm font-semibold text-fg-muted">{howMany(total)}</p>}>
        <div className="grid grid-cols-1 gap-3">
          <div ref={calendar} tabIndex={-1} className="stats-calendar-fit outline-none">
            <WorkoutCalendar days={trainedDays} weeks={weeks} today={today} period={period} month={month} onMonth={showMonth} picked={day} onPick={(d) => pickDay(d === day ? null : d)} />
          </div>
          {day ? (
            <button
              type="button"
              onClick={showAll}
              aria-label={`${shortDay(day)}, volver a ver el mes`}
              className="inline-flex min-h-11 items-center gap-2 justify-self-start rounded-key bg-surface-2 py-1.5 pr-2 pl-3.5 text-ui-sm font-semibold"
            >
              {shortDay(day)}
              <span className="grid size-8 place-items-center rounded-lg bg-surface-3">
                <Icon name="close" size={16} />
              </span>
            </button>
          ) : null}
          <div ref={list}>
            {/* El año ya está en el calendario, justo arriba. */}
            <Card as="section" label={`Entrenamientos ${day ? `del ${shortDay(day)}` : `de ${monthTitle(month).toLowerCase()}`}`} {...(day ? {} : { title: monthTitle(month).split(" ")[0], right: howMany(count) })}>
              {shown?.length ? (
                <ul className={cn("grid gap-1", !day && "mt-2")}>
                  {shown.map((i) => (
                    <HistoryRow key={i.id} item={i} tz={tz} today={today} />
                  ))}
                </ul>
              ) : failed ? (
                <Button variant="secondary" fullWidth className="mt-2" onClick={retry}>
                  Reintentar
                </Button>
              ) : shown ? null : (
                // Con el alto de los renglones que vienen: al volver de un entrenamiento, la altura de la pantalla se conserva.
                <div role="status" className="grid justify-center pt-4" style={{ minHeight: `${count * 4.5}rem` }}>
                  <Spinner />
                  <span className="sr-only">Cargando…</span>
                </div>
              )}
            </Card>
          </div>
        </div>
      </Section>
    </div>
  );
}
