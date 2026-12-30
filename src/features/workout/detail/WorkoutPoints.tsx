import Link from "next/link";
import { Flame } from "@/src/components/game";
import { Card, Icon, cn } from "@/src/components/ui";
import { pointsNote, type SeasonTotal, type WorkoutPoints as Points } from "../points-breakdown";

/** El total en una temporada y el link a su grupo. */
function SeasonLine({ season: s, own }: { season: SeasonTotal; own: boolean }) {
  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={cn("font-number text-ui-xl", own && s.total > 0 && "text-primary")}>+{s.total}</span>{" "}
        <span className="min-w-0 text-ui-md font-semibold break-words">en {s.seasonName}</span>
      </p>
      <GroupLink {...s} />
    </>
  );
}

const GroupLink = ({ groupId, groupName }: Pick<SeasonTotal, "groupId" | "groupName">) => (
  <Link href={`/group/${groupId}`} className="flex min-h-11 items-center gap-1 text-ui-sm font-semibold text-on-tone">
    <span className="min-w-0 break-words">{groupName}</span>
    <Icon name="chevron-right" size={16} className="shrink-0" />
  </Link>
);

/** Entre una temporada y la siguiente. */
const NEXT = "mt-2.5 border-t border-fg/20 pt-2.5";

/** Uno ajeno: el total por temporada, con su grupo, y nada más. */
export function WorkoutTotals({ totals }: { totals: SeasonTotal[] }) {
  if (totals.length === 0) return null;
  return (
    <Card as="section" tone="blue" label="Puntos">
      {totals.map((t, i) => (
        <div key={t.seasonId} className={cn(i > 0 && NEXT)}>
          <SeasonLine season={t} own={false} />
        </div>
      ))}
    </Card>
  );
}

/** Uno propio: lo que sumó él solo en cada temporada y de dónde salió. La semana va en `WeekPoints`. */
export function WorkoutPoints({ points }: { points: Points[] }) {
  if (points.length === 0) {
    return (
      <Card as="section" label="Puntos">
        <p className="text-ui-sm font-semibold">No suma en ninguna temporada. Cuenta para tus stats y para tu semana.</p>
      </Card>
    );
  }
  return (
    <Card as="section" tone="blue" label="Puntos">
      {points.map((p, i) => {
        const note = pointsNote(p);
        // Con un solo renglón y una explicación, la explicación alcanza.
        const rows = note && p.rows.length < 2 ? [] : p.rows;
        return (
          <div key={p.seasonId} className={cn(i > 0 && NEXT)}>
            <SeasonLine season={p} own />
            {note && <p className="text-ui-sm font-semibold">{note}</p>}
            {rows.length > 0 && (
              <dl className={cn("grid gap-1 text-ui-sm text-on-tone", note && "mt-2")}>
                {rows.map((r) => (
                  <div key={r.label} className="flex justify-between gap-3">
                    <dt>{r.label === "El día" ? r.label : "Por el tiempo"}</dt>
                    <dd className="font-number">{r.points}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        );
      })}
    </Card>
  );
}

/** Uno propio: la semana que cumpliste y el bono que conseguiste con él. Van aparte: no son puntos del entrenamiento. */
export function WeekPoints({ points }: { points: Points[] }) {
  const won = points.flatMap((p) => (p.week ? [{ ...p.week, seasonId: p.seasonId, seasonName: p.seasonName, groupId: p.groupId, groupName: p.groupName }] : []));
  if (won.length === 0) return null;
  const met = won.some((w) => w.met);
  return (
    <Card as="section" tone="orange" label={met ? "Semana cumplida" : "Bono de temporada"}>
      {/* Con letra grande el texto baja entero: "entrenamiento" no entra al lado de la llama. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Flame size={36} />
        <p className="min-w-min flex-1 text-[length:min(var(--text-ui-md),8vw)] leading-snug font-semibold">{met ? "Con este entrenamiento cumpliste tu semana" : "Con este entrenamiento sumaste un bono"}</p>
      </div>
      {won.map((w, i) => (
        <div key={w.seasonId} className={cn(i > 0 ? NEXT : "mt-2.5")}>
          <p className="text-ui-md font-semibold break-words">En {w.seasonName}</p>
          <GroupLink {...w} />
          <dl className="grid gap-1 text-ui-sm font-semibold">
            {w.met && <Reward label="Semana cumplida" points={w.points} />}
            {w.bonus > 0 && <Reward label="Bono de temporada" points={w.bonus} />}
          </dl>
        </div>
      ))}
    </Card>
  );
}

const Reward = ({ label, points }: { label: string; points: number }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
    <dt className="min-w-0">{label}</dt>
    <dd className="ml-auto font-number text-ui-md">+{points}</dd>
  </div>
);
