import Link from "next/link";
import type { ReactNode } from "react";
import { Card, cn, Icon, LinkButton, Medal, type Who } from "@/src/components/ui";
import { Duel, type DuelRival } from "./Duel";
import { HiddenMedal } from "./Hidden";
import { outsideCopy, seasonCopy, upcomingText, type Outside, type SeasonPending, type SeasonUpcoming } from "./season-copy";
import { WeekRing } from "./WeekRing";
import "./game.css";

export type SeasonLive = {
  state: "live";
  group: string;
  season: string;
  /** "Quedan 14 días" */
  timeLeft: string;
  /**
   * Lo tuyo. `points` se ve siempre. `rank: null` es el modo "Nadie": medalla tapada y sin duelo.
   * `standing: null`: no competís; la tarjeta dice por qué (`outside`).
   */
  standing: { rank: number | null; points: number } | null;
  /** "Estás a 110 de Nacho." Con duelo no se muestra, porque la pieza ya lo dice; con `standing: null`, tampoco. */
  phrase?: ReactNode;
  /** Abre la temporada desde toda la pieza, también con `standing: null`. Sin él no es un link. */
  href?: string;
  /**
   * El duelo: el inmediato de adelante, quienes empatan con vos y el inmediato de atrás.
   * Con `rank` nulo o sin `rivals` no se dibuja. En "Al de arriba", un solo rival y `hideNumbers`.
   */
  rivals?: DuelRival[];
  hideNumbers?: boolean;
  /** Con `rank` nulo: quiénes ya entrenaron esta semana, por nombre. */
  trained?: { who: Who; weekDays: number }[];
  /** Hace falta con `trained`. */
  weeklyGoal?: number;
  /** Una segunda temporada: una sola fila, sin duelo. */
  compact?: boolean;
  /** Con `standing: null`: por qué no competís. Sin dato, "pending". */
  outside?: Outside | null;
};

/** En `upcoming`, `action` es "Sumarme" o "Salir de la temporada", y lo que vaya abajo ("¿Cómo se suman?"). */
export type SeasonModuleProps = SeasonLive | (SeasonUpcoming & { action?: ReactNode }) | SeasonPending;

const OwnRank = ({ rank, size }: { rank: number | null; size: number }) => (rank === null ? <HiddenMedal size={size} label="Tu puesto está tapado" /> : <Medal rank={rank} size={size} />);

const OwnPoints = ({ points }: { points: number }) => (
  <>
    <span className="sr-only">Tus puntos: </span>
    {points}
  </>
);

/** Con `href`, el título abre el grupo desde toda la tarjeta; el botón queda arriba con `game-above`. */
const Title = ({ href, compact, children }: { href?: string; compact?: boolean; children: string }) => (
  <p className={compact ? "text-ui-sm font-bold" : "font-title text-ui-md"}>
    {href ? (
      <Link href={href} className="game-open">
        {children}
      </Link>
    ) : (
      children
    )}
  </p>
);

/** En juego, y no competís. */
function NotPlaying({ group, season, timeLeft, href, outside, compact }: SeasonLive) {
  const { title, text } = outsideCopy({ season, group, why: outside ?? "pending" });
  const small = compact ? "text-ui-xs text-on-tone" : "text-ui-sm text-on-tone";
  return (
    <Card as="section" label={title} tone="blue" className="relative isolate">
      <div className="flex items-center gap-[12px]">
        <Medal rank={0} size={compact ? 44 : 48} />
        <div className="min-w-0 flex-1">
          <Title href={href} compact={compact}>
            {title}
          </Title>
          <p className={small}>{text}</p>
          <p className={small}>{timeLeft}</p>
        </div>
      </div>
    </Card>
  );
}

function Upcoming({ season, dates, startsIn, startDate, joined, href, action }: SeasonUpcoming & { action?: ReactNode }) {
  return (
    <Card as="section" label={season} tone="blue" className="game-season-low relative isolate">
      <Title href={href}>{season}</Title>
      <p className="text-ui-sm text-on-tone">{dates}</p>
      <p className="mt-[10px] font-title text-ui-lg">{startsIn}</p>
      <p className="mt-[4px] flex items-center gap-[6px] text-ui-sm font-semibold">
        {joined ? <Icon name="check" size={16} className="shrink-0" /> : null}
        {upcomingText({ joined, startDate })}
      </p>
      {action ? <div className="game-above mt-[14px]">{action}</div> : null}
    </Card>
  );
}

function Live(props: SeasonLive) {
  const { group, season, timeLeft, standing, phrase, href, rivals, hideNumbers, trained, weeklyGoal, compact } = props;
  if (!standing) return <NotPlaying {...props} />;
  const { rank, points } = standing;
  const duel = rank !== null && !!rivals?.length;
  if (compact)
    return (
      <Card tone="blue" href={href}>
        <div className="flex items-center gap-[12px]">
          <OwnRank rank={rank} size={44} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 text-ui-sm font-bold">{group}</p>
            <p className="text-ui-xs text-on-tone">
              {season}, {timeLeft.charAt(0).toLowerCase() + timeLeft.slice(1)}
            </p>
            {phrase ? <p className="text-ui-xs text-on-tone">{phrase}</p> : null}
          </div>
          <p className="font-number text-ui-md">
            <OwnPoints points={points} />
          </p>
        </div>
      </Card>
    );
  return (
    <Card tone="blue" href={href}>
      <div className="flex flex-wrap items-center gap-x-[12px]">
        <OwnRank rank={rank} size={60} />
        <div className="min-w-[5.5rem] flex-1">
          <p className="font-title text-ui-md">{group}</p>
          <p className="text-ui-sm text-on-tone">{season}</p>
          <p className="text-ui-sm text-on-tone">{timeLeft}</p>
        </div>
        <p className="game-points-box ml-auto">
          <span className="font-number text-ui-lg leading-none">
            <OwnPoints points={points} />
          </span>
          <span aria-hidden className="text-ui-xs font-semibold text-on-tone">
            {rank === null ? "puntos tuyos" : "puntos"}
          </span>
        </p>
      </div>
      {duel ? <Duel me={points} rivals={rivals} hideNumbers={hideNumbers} /> : null}
      {rank === null && trained?.length && weeklyGoal ? (
        <ul aria-label="Ya entrenaron esta semana" className="game-rings mt-[12px]">
          {trained.map((t) => (
            <li key={t.who.id} aria-label={t.who.name}>
              <WeekRing who={t.who} days={t.weekDays} of={weeklyGoal} size={28} />
            </li>
          ))}
        </ul>
      ) : null}
      {phrase && !duel ? <p className="mt-[10px] text-ui-sm">{phrase}</p> : null}
    </Card>
  );
}

function Pending(props: SeasonPending) {
  const { title, text, action } = seasonCopy(props);
  const href = props.state === "published" ? undefined : props.href;
  const published = props.state === "published";
  return (
    <Card as="section" label={title} tone="blue" className={cn("relative isolate", published ? null : "game-season-low")}>
      <div className="flex items-center gap-[12px]">
        {/* Es un dibujo: no dice en qué puesto saliste. */}
        <span aria-hidden className="flex shrink-0">
          <Medal rank={published ? 1 : 0} size={48} />
        </span>
        <div className="min-w-0 flex-1">
          <Title href={href}>{title}</Title>
          <p className="text-ui-sm text-on-tone">{text}</p>
        </div>
      </div>
      {action ? (
        <LinkButton variant={action.primary ? "primary" : "secondary"} fullWidth href={action.href} className="game-above mt-[14px]">
          {action.label}
        </LinkButton>
      ) : null}
    </Card>
  );
}

/** La temporada de un grupo. Siempre azul. */
export function SeasonModule(props: SeasonModuleProps) {
  if (props.state === "live") return <Live {...props} />;
  if (props.state === "upcoming") return <Upcoming {...props} />;
  return <Pending {...props} />;
}
