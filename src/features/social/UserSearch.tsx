"use client";

import { useEffect, useState } from "react";
import { EmptyState, InlineNotice, SearchInput, Spinner } from "@/src/components/ui";
import { searchUsersAction } from "@/src/server/actions/social";
import { UserList } from "./UserList";

type Result = { id: string; name: string | null; photoUrl: string | null; isFollowing: boolean };
type Answer = { query: string; users: Result[] } | { query: string; error: string };

/** Buscar personas por nombre (prefijo, sin acentos). `children` es lo que se ve mientras no se busca nada. */
export function UserSearch({ autoFocus, children }: { autoFocus?: boolean; children?: React.ReactNode }) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const query = text.trim();
  const searching = query.length >= 2;

  useEffect(() => {
    if (query.length < 2) return;
    let current = true; // una respuesta vieja no pisa a la nueva
    const t = setTimeout(async () => {
      try {
        const r = await searchUsersAction(query);
        if (current) setAnswer(r.ok ? { query, users: r.data } : { query, error: r.error });
      } catch {
        if (current) setAnswer({ query, error: "No pudimos conectarnos. Probá de nuevo." });
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [query]);

  // Mientras llega lo nuevo se ve lo anterior, para que la lista no parpadee en cada letra.
  const pending = searching && answer?.query !== query;

  return (
    <div className="grid grid-cols-1 gap-3">
      <SearchInput label="Buscar personas" placeholder="Buscar por nombre" value={text} onChange={setText} autoFocus={autoFocus} />
      {!searching ? (
        children
      ) : !answer ? (
        <p role="status" className="grid min-h-14 place-items-center text-fg-muted">
          <Spinner />
          <span className="sr-only">Buscando…</span>
        </p>
      ) : "error" in answer ? (
        <InlineNotice kind="danger">{answer.error}</InlineNotice>
      ) : answer.users.length ? (
        <section aria-labelledby="results-title" aria-busy={pending}>
          <h2 id="results-title" className="flex min-h-10 items-center px-1 font-title text-ui-md text-pink">
            Resultados
          </h2>
          <UserList users={answer.users.map(({ isFollowing, ...u }) => ({ ...u, relation: { isFollowing, followsMe: false } }))} emptyTitle="" />
        </section>
      ) : (
        <div role="status">
          <EmptyState tone="pink" pose="search" title="No encontramos a nadie con ese nombre." description="Probá con otro nombre o con el apellido." />
        </div>
      )}
    </div>
  );
}
