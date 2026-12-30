"use client";
import { useState } from "react";
import { Card, Sheet } from "@/src/components/ui";
import { GROUP_LABEL } from "@/src/features/exercises";
import type { StatsRange, UserStats } from "@/src/server/stats";
import { Bars } from "./Bars";
import { formatHours, formatInt } from "./format";
import { RANGE_PHRASE } from "./range";
import { times } from "./sport";

const groupName = (key: string) => GROUP_LABEL[key] ?? key;

/** El tiempo de cada entrenamiento repartido entre los músculos que trabajó. Sin ejercicios, no se dibuja. */
export function MuscleGroups({ data, range }: { data: UserStats["muscleMinutes"]; range: StatsRange }) {
  const [group, setGroup] = useState<string | null>(null);
  const top = data.muscles[0];
  const total = data.groups.reduce((n, g) => n + g.minutes, 0);
  if (!top || total === 0) return null;
  return (
    <>
      <Card title="Por grupo muscular">
        <p className="mt-1 text-ui-xs text-on-tone">
          El músculo que más entrenaste: <b className="text-fg">{top.name.toLowerCase()}</b>, en {formatInt(top.workouts)}{" "}
          {top.workouts === 1 ? "entrenamiento" : "entrenamientos"}.
        </p>
        <Bars
          label="Minutos por grupo muscular"
          onPick={setGroup}
          rows={data.groups.map((g) => ({
            key: g.groupKey,
            name: groupName(g.groupKey),
            value: g.minutes,
            display: formatHours(g.minutes),
            note: `${Math.round((g.minutes / total) * 100)} %`,
          }))}
        />
      </Card>
      <Sheet open={group !== null} onClose={() => setGroup(null)} title={group ? groupName(group) : undefined}>
        <p className="text-ui-sm text-fg-muted">Minutos por músculo, {RANGE_PHRASE[range]}.</p>
        <Bars
          label={`Minutos por músculo de ${group ? groupName(group) : ""}`}
          rows={data.muscles
            .filter((m) => m.groupKey === group)
            .map((m) => ({ key: m.muscleId, name: m.name, value: m.minutes, display: formatHours(m.minutes), note: times(m.workouts) }))}
        />
      </Sheet>
    </>
  );
}
