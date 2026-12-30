import Link from "next/link";
import { cn, Icon, Medal, whoName } from "@/src/components/ui";
import { HiddenChip, HiddenMedal } from "./Hidden";
import { Face } from "./Face";
import { changeLabel, gapLabel, standingView } from "./standing";
import type { StandingData, WeekMark } from "./types";
import { WeekStrip } from "./WeekStrip";
import { WeekTicks } from "./WeekTicks";

export type StandingRowProps = {
  /** Un `ViewRow` del contrato 5.5 sirve tal cual: trae a la persona. */
  row: StandingData;
  weeklyGoal: number;
  /** Las semanas de la temporada, debajo del nombre. Sale de `weekMarks`. */
  marks?: WeekMark[];
  /** Esconde los días de esta semana: resultados y hoja con todos. */
  hideWeek?: boolean;
  /** Sin columna de puesto: la hoja con todos cuando el puesto está tapado. */
  showRank?: boolean;
  /** El orden no es el oficial: el puesto va sin medalla. */
  medals?: boolean;
  /** Reemplaza a los puntos cuando la tabla se ordena por otro dato: `{ amount: "19", label: "días" }`. */
  value?: { amount: string; label: string };
  /** Reemplaza a los días de la semana: "A 110 de Nacho". */
  detail?: string;
  /** Debajo del número: "18 días". */
  caption?: string;
  /** Puntos que te lleva quien tenés arriba. */
  gap?: number;
  /** Dibuja el enganche con la fila de abajo, que es la tuya. */
  linked?: boolean;
  /** Puestos que subió (+) o bajó (−). */
  change?: number;
  /** Corte de "acá se saltean puestos" antes de esta fila. */
  separated?: boolean;
  /** Abre el perfil. Sin `href` ni `onSelect` la fila no se toca. Con `hasProfile: false` se ignoran los dos. */
  href?: string;
  /** En vez de navegar, abre sus números. Solo desde un componente cliente. */
  onSelect?: () => void;
};

/** Una fila de la tabla. Va adentro de un `ol` (por puesto) o un `ul` (por nombre). */
export function StandingRow({ row, weeklyGoal, marks, hideWeek, showRank = true, medals = true, value, detail, caption, gap, linked, change, separated, href, onSelect }: StandingRowProps) {
  const { who } = row;
  const { place, points, tag } = standingView(row, { showRank, medals });
  const under = gap === undefined ? caption : gapLabel(gap);
  // Quien ya no compite y la cuenta eliminada van apagados.
  const dim = tag || !row.hasProfile;
  // El lima es para quien compite: tu fila de "Ya no compiten" va apagada como las demás.
  const mine = who.you && !tag;
  // Con la tira de semanas el lugar no sobra: la flecha baja al renglón de abajo.
  const beside = !marks && !under;
  const arrow = change ? (
    <span role="img" aria-label={changeLabel(change)} className="flex">
      <Icon name={change > 0 ? "arrow-up" : "arrow-down"} size={beside ? 16 : 14} />
    </span>
  ) : null;
  const inside = (
    <>
      {place.kind === "medal" ? <Medal rank={place.rank} size={32} /> : null}
      {place.kind === "number" ? <span className="w-[32px] shrink-0 text-center font-number text-ui-md">{place.rank}</span> : null}
      {place.kind === "hidden" ? <HiddenMedal /> : null}
      {tag && showRank ? <span aria-hidden className="w-[32px] shrink-0" /> : null}
      <Face who={who} size={40} />
      <span className="min-w-[4.75rem] flex-1">
        <b className={cn("block break-words", mine ? "text-ui-md" : "text-ui-sm", dim && "text-on-tone")}>{whoName(who)}</b>
        {tag ? (
          <span className="game-tag" data-state={row.state}>
            {tag}
          </span>
        ) : (
          <>
            {detail ? <span className="block text-ui-xs font-semibold">{detail}</span> : null}
            {hideWeek || detail ? null : (
              <span className="flex flex-wrap items-center gap-x-[8px]">
                <WeekTicks days={row.weekDays} of={weeklyGoal} />
                <span aria-hidden className="game-standing-soft text-ui-xs">
                  {row.weekDays} de {weeklyGoal} días
                </span>
              </span>
            )}
            {marks ? <WeekStrip weeks={marks} /> : null}
          </>
        )}
      </span>
      <span className={cn("ml-auto flex shrink-0 items-center gap-[10px]", dim && "text-on-tone")}>
        {beside ? arrow : null}
        <span className="flex flex-col items-end">
          {value ? (
            <span className={cn("font-number", mine ? "text-ui-lg" : "text-ui-md")}>
              {value.amount}
              <span className="sr-only"> {value.label}</span>
            </span>
          ) : points.kind === "number" ? (
            <span className={cn("font-number", mine ? "text-ui-lg" : "text-ui-md")}>
              {points.points}
              <span className="sr-only"> puntos</span>
            </span>
          ) : points.kind === "hidden" ? (
            <HiddenChip />
          ) : null}
          {under || (arrow && !beside) ? (
            <span className={cn("flex items-center gap-[4px] text-ui-xs", gap === undefined ? "game-standing-soft" : "font-bold")}>
              {beside ? null : arrow}
              {under}
            </span>
          ) : null}
        </span>
      </span>
    </>
  );
  const shared = { className: "game-standing", "data-me": mine || undefined, "data-out": tag || !row.hasProfile ? true : undefined };
  return (
    <li value={place.kind === "medal" || place.kind === "number" ? place.rank : undefined} aria-current={who.you || undefined} className="list-none">
      {separated ? (
        <span aria-hidden className="game-cut">
          <i />
          <i />
          <i />
        </span>
      ) : null}
      {row.hasProfile && onSelect ? (
        <button type="button" onClick={onSelect} {...shared}>
          {inside}
        </button>
      ) : row.hasProfile && href ? (
        <Link href={href} {...shared}>
          {inside}
        </Link>
      ) : (
        <div {...shared}>{inside}</div>
      )}
      {linked ? <span aria-hidden className="game-link" /> : null}
    </li>
  );
}
