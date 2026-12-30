"use client";
import { useEffect, useRef, useState } from "react";
import { RoutineRow } from "@/src/components/game";
import { Avatar, Button, cn, EmptyState, Icon, InlineNotice, LinkButton, PageHeader, SearchInput } from "@/src/components/ui";
import { FollowButton } from "@/src/features/social/FollowButton";
import { personName } from "@/src/lib/person";
import { plural } from "@/src/lib/plural";
import type { PersonRoutine, RoutinePerson } from "./people";
import { loadPersonRoutinesAction, searchRoutinePeopleAction } from "./people-actions";
import { countText, emptyPeople, firstName } from "./people-view";
import { InviteFriendButton } from "./InviteFriendButton";
import { useCopyRoutine } from "./useCopyRoutine";

type Loaded = PersonRoutine[] | "loading" | "error";
type Found = { mine: RoutinePerson[]; others: RoutinePerson[] };

/** Copiar la rutina de alguien: un buscador, las caras de tu gente y las rutinas de la cara elegida. */
export function RoutinePeopleScreen({ people, mineCount, first }: { people: RoutinePerson[]; mineCount: number; first: { person: RoutinePerson; routines: PersonRoutine[] } | null }) {
  /** La última persona elegida desde el buscador: pasa primera en la fila, estuviera o no. */
  const [extra, setExtra] = useState<RoutinePerson | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(first?.person.id ?? null);
  const [routines, setRoutines] = useState<Record<string, Loaded>>(first ? { [first.person.id]: first.routines } : {});
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | "loading" | "error" | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const { pending, copy } = useCopyRoutine();
  const asked = useRef(0);

  const row = extra ? [extra, ...people.filter((p) => p.id !== extra.id)] : people;
  const picked = row.find((p) => p.id === pickedId) ?? null;

  const load = async (id: string) => {
    setRoutines((r) => ({ ...r, [id]: "loading" }));
    const res = await loadPersonRoutinesAction(id).catch(() => null);
    setRoutines((r) => ({ ...r, [id]: res?.ok ? res.data.routines : "error" }));
  };
  const pick = (p: RoutinePerson, fromSearch = false) => {
    if (fromSearch) setExtra(p);
    setPickedId(p.id);
    setQuery("");
    setFound(null);
    if (!Array.isArray(routines[p.id])) void load(p.id);
  };

  // Buscar mientras se escribe, con una pausa. Solo vale la respuesta del último pedido.
  useEffect(() => {
    const q = query.trim();
    const mine = ++asked.current;
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin texto no hay resultados
      setFound(null);
      return;
    }
    setFound("loading");
    const t = setTimeout(async () => {
      const res = await searchRoutinePeopleAction(q).catch(() => null);
      if (asked.current === mine) setFound(res?.ok ? res.data : "error");
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const copyOne = (r: PersonRoutine, ownerId: string) => {
    setCopyingId(r.id);
    copy(r.id, "Listo: la rutina ya está en tus rutinas", () =>
      setRoutines((all) => ({ ...all, [ownerId]: (all[ownerId] as PersonRoutine[]).map((x) => (x.id === r.id ? { ...x, copied: true } : x)) }))
    );
  };

  const list = picked ? routines[picked.id] : undefined;
  const empty = emptyPeople(mineCount);

  return (
    <>
      <PageHeader title="Rutinas de tu gente" parent="/routines" />
      <div className="grid grid-cols-1 gap-4">
        <SearchInput label="Buscar personas" placeholder="Buscar a una persona" value={query} onChange={setQuery} />

        {found !== null ? (
          <Results found={found} onPick={(p) => pick(p, true)} />
        ) : (
          <>
            {row.length > 0 ? (
              <ul aria-label="Tu gente" className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                {row.map((p) => (
                  <li key={p.id} className="w-[76px] shrink-0">
                    <button type="button" aria-pressed={p.id === pickedId} aria-label={`${personName(p)}, ${countText(p.routineCount)}`} onClick={() => pick(p)} className="grid w-full min-h-11 justify-items-center gap-1 rounded-2xl p-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg">
                      <Avatar name={personName(p)} src={p.photoUrl} size="lg" className={cn(p.id === pickedId && "ring-[3px] ring-pink")} />
                      <span className={cn("line-clamp-2 w-full text-ui-xs break-words", p.id === pickedId ? "font-bold" : "font-semibold text-fg-muted")}>{firstName(personName(p))}</span>
                      <span className="text-ui-xs text-fg-muted">{p.routineCount === 0 ? "ninguna" : countText(p.routineCount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {picked ? (
              <section aria-labelledby="people-title" className="grid grid-cols-1 gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="people-title" className="font-title text-ui-md text-pink">
                    Las de {firstName(personName(picked))}
                  </h2>
                  {!picked.isFollowing ? <FollowButton userId={picked.id} userName={personName(picked)} isFollowing={false} size="sm" inList /> : null}
                </div>
                {list === "loading" || list === undefined ? (
                  <div role="status" aria-label="Cargando rutinas" className="h-20 rounded-card bg-well motion-safe:animate-pulse" />
                ) : list === "error" ? (
                  <InlineNotice kind="danger" action={<Button variant="secondary" size="sm" onClick={() => void load(picked.id)}>Reintentar</Button>}>
                    No pudimos cargar sus rutinas.
                  </InlineNotice>
                ) : list.length === 0 ? (
                  <EmptyState as="h2" tone="pink" pose="search" title={`${firstName(personName(picked))} no compartió ninguna rutina`} description="Solo se ven las rutinas que cada uno marca como públicas. Pedile la suya: te la manda con un link." />
                ) : (
                  <ul className="grid grid-cols-1 gap-2.5">
                    {list.map((r) => (
                      <RoutineRow
                        key={r.id}
                        routine={{ id: r.id, name: r.name, muscles: r.muscles }}
                        detail={`${plural(r.exerciseCount, "ejercicio", "ejercicios")} · ${plural(r.setCount, "serie", "series")}`}
                        href={`/routines/${r.id}`}
                        right={
                          r.copied ? (
                            <span className="flex min-h-11 items-center gap-1 px-2 text-ui-sm font-bold text-primary">
                              <Icon name="check" size={16} />
                              Copiada
                            </span>
                          ) : (
                            <Button size="sm" variant="secondary" aria-label={`Copiar ${r.name}`} pending={pending && copyingId === r.id} disabled={pending} onClick={() => copyOne(r, picked.id)}>
                              Copiar
                            </Button>
                          )
                        }
                      />
                    ))}
                  </ul>
                )}
              </section>
            ) : (
              <EmptyState
                as="h2"
                tone="pink"
                pose={empty.kind === "nobody" ? "wave" : "search"}
                title={empty.title}
                description={empty.description}
                action={
                  empty.kind === "nobody" ? (
                    <InviteFriendButton />
                  ) : (
                    <>
                      <LinkButton href="/routines/import" variant="secondary" fullWidth>
                        Importar una rutina
                      </LinkButton>
                      <LinkButton href="/routines/new" variant="secondary" fullWidth>
                        Crear la mía
                      </LinkButton>
                    </>
                  )
                }
              />
            )}
          </>
        )}
      </div>
    </>
  );
}

function Results({ found, onPick }: { found: Found | "loading" | "error"; onPick(p: RoutinePerson): void }) {
  if (found === "loading") return <div role="status" aria-label="Buscando" className="h-20 rounded-card bg-well motion-safe:animate-pulse" />;
  if (found === "error") return <InlineNotice kind="danger">No pudimos buscar. Revisá tu conexión y probá de nuevo.</InlineNotice>;
  if (found.mine.length + found.others.length === 0) return <p className="px-1 text-ui-sm text-fg-muted">No encontramos a nadie con ese nombre.</p>;
  const group = (title: string, list: RoutinePerson[]) =>
    list.length === 0 ? null : (
      <section aria-label={title} className="grid grid-cols-1 gap-2">
        <h2 className="px-1 font-title text-ui-md text-pink">{title}</h2>
        <ul className="grid grid-cols-1 rounded-card px-4 py-2 tone-pink">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p)} className="flex min-h-14 w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg">
                <Avatar name={personName(p)} src={p.photoUrl} size="md" />
                <span className="min-w-0 flex-1">
                  <b className="line-clamp-2 text-ui-sm break-words">{personName(p)}</b>
                  <span className="block text-ui-xs text-on-tone">{countText(p.routineCount)}</span>
                </span>
                <Icon name="chevron-right" size={18} className="shrink-0 text-pink" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <div className="grid grid-cols-1 gap-3">
      {group("De tu gente", found.mine)}
      {group("Otras personas", found.others)}
    </div>
  );
}
