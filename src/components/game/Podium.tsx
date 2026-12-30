import Link from "next/link";
import { cn, Medal, whoName, type Who } from "@/src/components/ui";
import { Face, hasFace } from "./Face";
import { podiumOrder } from "./podium-order";
import { WeekTicks } from "./WeekTicks";

export type PodiumEntry = {
  who: Who;
  /** Falso para una cuenta eliminada: sin cara y sin link. */
  hasProfile?: boolean;
  rank: number;
  points: number;
  /** Días de esta semana; sin él no van las rayitas. */
  weekDays?: number;
  href?: string;
};

/** Los tres primeros, en el orden de la tabla. Solo con puntos a la vista: en los otros modos no hay podio. */
export function Podium({ entries, weeklyGoal, onSelect, animate }: { entries: PodiumEntry[]; weeklyGoal: number; /** En vez de ir al perfil. */ onSelect?: (userId: string) => void; /** Sube 3.º, 2.º y 1.º, de a uno. */ animate?: boolean }) {
  if (entries.length === 0) return null;
  return (
    <ol aria-label="Podio" className="flex items-end gap-[8px]">
      {podiumOrder(entries).map(({ entry: e, step }) => {
        const label = `${whoName(e.who)}, puesto ${e.rank}, ${e.points} puntos`;
        const gone = e.hasProfile === false;
        const inside = (
          <>
            {hasFace(e.who) ? <Face who={e.who} size={step === 1 ? 64 : 52} /> : null}
            <b className={cn("game-podium-name", gone ? "text-center text-on-tone" : "truncate")} data-me={e.who.you || undefined}>
              {whoName(e.who)}
            </b>
            {e.weekDays === undefined ? <span className="h-[8px]" /> : <WeekTicks days={e.weekDays} of={weeklyGoal} />}
            <span className="game-step" data-step={step} data-me={e.who.you || undefined}>
              <Medal rank={e.rank} size={44} />
              <span className="game-podium-points font-number">{e.points}</span>
            </span>
          </>
        );
        const className = "flex w-full flex-col items-center";
        return (
          <li key={e.who.id} aria-current={e.who.you || undefined} className={animate ? "min-w-0 flex-1 animate-rise-in" : "min-w-0 flex-1"} style={animate ? { animationDelay: `${(3 - step) * 500}ms` } : undefined}>
            {onSelect && !gone ? (
              <button type="button" aria-label={label} onClick={() => onSelect(e.who.id)} className={className}>
                {inside}
              </button>
            ) : e.href && !gone ? (
              <Link href={e.href} aria-label={label} className={className}>
                {inside}
              </Link>
            ) : (
              <div role="group" aria-label={label} className={className}>
                {inside}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
