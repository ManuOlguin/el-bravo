import { Card } from "@/src/components/ui";
import { Flame } from "./Flame";
import { streakLabel, type DayView } from "./week";
import { WeekDays } from "./WeekDays";

export type WeekModuleProps = {
  state: "on-track" | "met" | "empty" | "broken";
  /** "Falta un día, y es hoy" */
  title: string;
  /** "2 de 3 días" */
  detail: string;
  days: DayView[];
  /** Semanas seguidas. 0 o `null` no se muestra. Va una sola vez por pantalla. */
  streak: number | null;
  href?: string;
};

/** Tu semana. Siempre naranja; cumplida, naranja claro. */
export function WeekModule({ state, title, detail, days, streak, href }: WeekModuleProps) {
  return (
    <section aria-label="Tu semana">
      <Card tone="orange" href={href} className={state === "met" ? "tone-met! game-week-met" : undefined}>
        <div className="flex flex-wrap items-start justify-between gap-[10px]">
          <div className="min-w-[min(7rem,100%)] flex-1">
            <p className="font-title text-ui-md">{title}</p>
            <p className="mt-[2px] text-ui-sm text-on-tone">{detail}</p>
          </div>
          {state === "broken" ? (
            <span className="ml-auto text-on-tone">
              <Flame size={36} off />
            </span>
          ) : streak ? (
            <p className="ml-auto flex shrink-0 flex-col items-end">
              <span className="flex items-center gap-[4px]">
                <Flame size={32} />
                <span className="game-streak font-number text-ui-xl">{streak}</span>
              </span>
              <span className="text-ui-xs text-on-tone">{streakLabel(streak)}</span>
            </p>
          ) : null}
        </div>
        <WeekDays days={days} className="mt-[14px]" />
      </Card>
    </section>
  );
}
