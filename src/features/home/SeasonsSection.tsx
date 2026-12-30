import { SeasonModule } from "@/src/components/game";
import { EmptyState, LinkButton, Section } from "@/src/components/ui";
import { JoinGroupButton } from "@/src/features/group/JoinGroupSheet";
import type { HomeLiveSeason, HomeSeasons } from "./queries";

/** "Estás a **110** de Nacho y a 122 de Flor." Con duelo, el módulo no la muestra. */
function SeasonPhrase({ text }: { text: string }) {
  const m = /^(Estás a )(\d+)(.*)$/.exec(text);
  return m ? (
    <>
      {m[1]}
      <b>{m[2]}</b>
      {m[3]}
    </>
  ) : (
    text
  );
}

/** La primera va entera; las demás, en un renglón. */
function LiveSeason({ season: s, compact }: { season: HomeLiveSeason; compact: boolean }) {
  const phrase = compact ? s.shortPhrase : s.phrase;
  return (
    <SeasonModule
      state="live"
      compact={compact}
      href={`/group/${s.groupId}`}
      group={s.groupName}
      season={s.seasonName}
      timeLeft={s.timeLeft}
      standing={s.standing}
      outside={s.outside}
      phrase={phrase ? <SeasonPhrase text={phrase} /> : undefined}
      rivals={s.rivals.length > 0 ? s.rivals : undefined}
      hideNumbers={s.hideNumbers}
      trained={s.trained.length > 0 ? s.trained : undefined}
      weeklyGoal={s.weeklyGoal}
    />
  );
}

export function SeasonsSection({ seasons }: { seasons: HomeSeasons }) {
  const { firstGroup, live, upcoming, unpublished } = seasons;
  return (
    <Section title="Tus temporadas">
      <div className="grid grid-cols-1 gap-3">
        {!firstGroup ? (
          <EmptyState
            tone="blue"
            pose="podium"
            title="Competí con tus amigos"
            description="Armá un grupo y una temporada. Suma quien entrena seguido, no quien levanta más."
            action={
              <>
                <LinkButton href="/groups/new" variant="secondary" fullWidth>
                  Crear un grupo
                </LinkButton>
                <JoinGroupButton variant="secondary" label="Tengo un código" />
              </>
            }
          />
        ) : live.length + upcoming.length + unpublished.length === 0 ? (
          <SeasonModule state="none" group={firstGroup.name} href={`/group/${firstGroup.id}`} createHref={firstGroup.isAdmin ? `/group/${firstGroup.id}/season/new` : undefined} />
        ) : null}
        {live.map((s, i) => (
          <LiveSeason key={s.seasonId} season={s} compact={i > 0} />
        ))}
        {/* Gigante solo la primera, y solo si no hay ninguna en juego: esa ya es lo principal. */}
        {upcoming.map((s, i) => (
          <SeasonModule key={s.seasonId} state="upcoming" season={s.seasonName} days={s.days} detail={s.groupName} href={`/group/${s.groupId}`} small={live.length > 0 || i > 0} />
        ))}
        {unpublished.map((s) => (
          <SeasonModule key={s.seasonId} state="unpublished" group={s.groupName} season={s.seasonName} href={`/group/${s.groupId}`} />
        ))}
      </div>
    </Section>
  );
}
