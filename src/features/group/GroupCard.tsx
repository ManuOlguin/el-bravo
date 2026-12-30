import { Avatar, Card, Icon, Medal, Pill } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { toWho } from "@/src/lib/person";
import { ordinal } from "@/src/features/season/board";
import { timeLeftLabel } from "@/src/features/season/format";
import { GroupPhoto } from "./GroupPhoto";
import type { MyGroupItem } from "./my-groups";
import "@/src/components/game/game.css";

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Cómo viene la temporada: lo que se lee primero y el renglón de abajo. */
function seasonCopy({ season, today }: MyGroupItem): { state: string; detail: string | null } {
  if (!season) return { state: "Sin temporada", detail: null };
  if (season.state === "unpublished") return { state: "Terminó. Faltan los resultados", detail: season.name };
  const left = lower(timeLeftLabel(today, season.endDate));
  const detail = `${season.name} · ${left}`;
  if (season.rank !== null) return { state: `Vas ${ordinal(season.rank)}`, detail };
  // Con el puesto tapado van tus puntos; si tampoco hay, el nombre de la temporada toma su lugar.
  return season.points === null ? { state: season.name, detail: left } : { state: `Llevás ${plural(season.points, "punto", "puntos")}`, detail };
}

/** Un grupo: su foto, cómo viene su temporada y quién entrenó hoy. Se toca entero. */
export function GroupCard({ group, viewerId }: { group: MyGroupItem; viewerId: string }) {
  const { season, trainedToday } = group;
  const { state, detail } = seasonCopy(group);
  return (
    <Card tone={season ? "blue" : "gray"} className={season?.state === "unpublished" ? "game-season-low" : undefined} href={`/group/${group.id}`}>
      <span className="flex items-center gap-3.5">
        {/* Con letra grande el texto baja debajo de la foto en vez de partir los nombres. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-3">
          <span className="relative shrink-0">
            <GroupPhoto name={group.name} url={group.photoUrl} size={56} />
            {season?.rank ? <Medal rank={season.rank} size={32} className="absolute -right-2 -bottom-2" /> : null}
          </span>
          <span className="min-w-[min(100%,8rem)] flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="line-clamp-3 min-w-0 font-title text-ui-md break-words">{group.name}</span>
              {group.role === "admin" ? <Pill>Admin</Pill> : null}
            </span>
            <span className="mt-0.5 block text-ui-sm font-semibold">{state}</span>
            {detail ? <span className="block text-ui-xs text-on-tone">{detail}</span> : null}
          </span>
        </span>
        <Icon name="chevron-right" size={20} className="shrink-0 text-on-tone" />
      </span>
      {group.description ? <span className="mt-3 line-clamp-2 text-ui-sm text-on-tone">{group.description}</span> : null}
      <span className="mt-2.5 flex min-h-7 flex-wrap items-center gap-2">
        {trainedToday.length ? (
          <span aria-hidden className="flex gap-1">
            {trainedToday.slice(0, 5).map((u) => (
              <Avatar key={u.id} who={toWho(u, viewerId)} size="xs" />
            ))}
          </span>
        ) : null}
        <span className="text-ui-xs font-semibold">
          {trainedToday.length ? plural(trainedToday.length, "entrenó hoy", "entrenaron hoy") : "Hoy todavía no entrenó nadie"}
        </span>
      </span>
    </Card>
  );
}
