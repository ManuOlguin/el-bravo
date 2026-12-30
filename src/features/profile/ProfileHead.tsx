import Link from "next/link";
import { Flame } from "@/src/components/game";
import { Avatar, Card, cn, type Who } from "@/src/components/ui";
import { formatInt } from "@/src/features/stats/format";
import type { ProfileStats } from "@/src/server/stats";
import { countedWeeks } from "@/src/server/stats/week";
import { trainedTime } from "./labels";

/** Desde acá el nombre baja un escalón de letra: entero importa más que grande. */
const LONG_NAME = 20;

export type ProfileHeadStats = Pick<ProfileStats, "currentStreakWeeks" | "perfectWeeks" | "totals" | "goalProgress">;

export type ProfileHeadProps = {
  who: Who;
  userId: string;
  bio: string | null;
  /** "Desde agosto de 2026" */
  since: string;
  /** "Se siguen", "Te sigue" */
  relation?: string | null;
  /** "Sofi, Tomi y 4 más" */
  mutual?: string | null;
  counts: { followers: number; following: number; workouts: number };
  /** De siempre (`range: "all"`). Sin entrenamientos no se muestran. */
  stats: ProfileHeadStats | null;
  /** `p` si la cabecera de la pantalla ya tiene el nombre como título. */
  nameAs?: "h1" | "p";
  /** El botón: "Editar perfil" en el tuyo, "Seguir" en el de otra persona. */
  children: React.ReactNode;
};

const FollowLink = ({ href, n, one, many }: { href: string; n: number; one: string; many: string }) => (
  <Link href={href} className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-key active:bg-fg/10">
    <b className="font-number text-fg">{formatInt(n)}</b> {n === 1 ? one : many}
  </Link>
);

const Tile = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-scrim/24 px-3 py-2.5">
    <dt className="text-ui-xs text-on-tone">{label}</dt>
    <dd className="font-number text-ui-md break-words">{children}</dd>
  </div>
);

/**
 * Quién es: la cara, el nombre, cuántos la siguen y a cuántos sigue, la bio, desde cuándo y, debajo del botón,
 * sus cuatro números de siempre. Siempre rosa. Sirve para tu perfil y para el de otra persona.
 */
export function ProfileHead({ who, userId, bio, since, relation, mutual, counts, stats, nameAs: Name = "h1", children }: ProfileHeadProps) {
  const streak = stats?.currentStreakWeeks ?? 0;
  const weeks = countedWeeks(stats?.goalProgress ?? []);
  return (
    <Card as="section" tone="pink" label={who.you ? "Quién sos" : "Quién es"}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span aria-hidden>
          <Avatar who={who} size="xl" />
        </span>
        <div className="min-w-[min(8rem,100%)] flex-1">
          <Name className={cn("font-title break-words", who.name.length > LONG_NAME ? "text-ui-md" : "text-ui-lg")}>{who.name}</Name>
          {/* El "·" cuelga a la izquierda del segundo: si baja de renglón, queda afuera y no se ve suelto. */}
          <nav aria-label="Seguidores y seguidos" className="flex flex-wrap gap-x-4 overflow-x-clip text-ui-sm text-on-tone">
            <FollowLink href={`/u/${userId}/followers`} n={counts.followers} one="seguidor" many="seguidores" />
            <span className="relative inline-flex">
              <span aria-hidden className="absolute inset-y-0 -left-4 grid w-4 place-items-center">
                ·
              </span>
              <FollowLink href={`/u/${userId}/following`} n={counts.following} one="seguido" many="seguidos" />
            </span>
          </nav>
        </div>
      </div>
      {bio ? <p className="mt-2 text-ui-sm break-words">{bio}</p> : null}
      <p className="mt-2 text-ui-xs text-on-tone">
        {since}
        {relation ? (
          <>
            {" · "}
            <b className="text-fg">{relation}</b>
          </>
        ) : null}
      </p>
      {mutual ? (
        <p className="mt-1 text-ui-xs text-on-tone">
          Seguidores en común: <b className="text-fg">{mutual}</b>
        </p>
      ) : null}
      <div className="mt-3.5">{children}</div>
      {stats && counts.workouts > 0 ? (
        <dl className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(max(40%,min(7.25rem,100%)),1fr))] gap-2">
          <Tile label="Entrenos">{formatInt(stats.totals.workouts)}</Tile>
          <Tile label="Tiempo entrenado">{trainedTime(stats.totals.minutes)}</Tile>
          <Tile label="Racha actual">
            <span className="flex flex-wrap items-center gap-x-1.5">
              <Flame size={20} off={streak === 0} />
              {streak} <span className="text-ui-sm font-bold font-stretch-normal tracking-normal">{streak === 1 ? "semana" : "semanas"}</span>
            </span>
          </Tile>
          <Tile label="Semanas cumplidas">{weeks ? `${formatInt(stats.perfectWeeks)} de ${formatInt(weeks)}` : "0"}</Tile>
        </dl>
      ) : null}
    </Card>
  );
}
