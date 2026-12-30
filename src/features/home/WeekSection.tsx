import { WeekModule } from "@/src/components/game";
import type { WeekView } from "./week";

/** "Tu semana". Todo el módulo abre Stats. */
export function WeekSection({ week }: { week: WeekView }) {
  return (
    <div>
      {/* Sin `Section`: `WeekModule` ya es la región "Tu semana", y con las dos se leería dos veces. */}
      <div className="flex min-h-12 items-center px-1">
        <h2 className="min-w-0 font-title text-ui-lg break-words">Tu semana</h2>
      </div>
      <WeekModule state={week.state} title={week.title} detail={week.detail} days={week.days} streak={week.streak} href="/stats" />
    </div>
  );
}
