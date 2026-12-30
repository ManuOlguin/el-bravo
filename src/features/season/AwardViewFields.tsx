import { Switch } from "@/src/components/ui";
import type { AwardViewSettings } from "@/src/server/seasons/changes";
import type { PointsVisibility } from "@/src/server/seasons/visibility-core";

/** Qué se cuenta de los premios en el grupo mientras se juega. Los nombres están siempre en "¿Cómo se suman?". */
export function AwardViewFields({ mode, value, onChange }: { mode: PointsVisibility; value: AwardViewSettings; onChange(v: AwardViewSettings): void }) {
  const { showAwards, showAwardPoints, showAwardLeaders } = value;
  const blind = mode !== "all";
  return (
    <div className="grid grid-cols-1 gap-1 rounded-key bg-well px-3 py-1">
      <Switch label="Mostrar los premios en el grupo" checked={showAwards} onChange={(v) => onChange({ ...value, showAwards: v })} />
      <Switch label="Mostrar cuántos puntos da cada uno" checked={showAwards && showAwardPoints} disabled={!showAwards} onChange={(v) => onChange({ ...value, showAwardPoints: v })} />
      <Switch
        label="Mostrar quién va ganando"
        description={blind ? "Con los puntos tapados no se puede: mostraría el orden." : undefined}
        checked={showAwards && !blind && showAwardLeaders}
        disabled={!showAwards || blind}
        onChange={(v) => onChange({ ...value, showAwardLeaders: v })}
      />
    </div>
  );
}
