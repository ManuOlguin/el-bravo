"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Avatar, Button, cn, Icon, SearchInput, Sheet, Spinner, toast, toastResult } from "@/src/components/ui";
import { toWho } from "@/src/lib/person";
import { orOffline } from "@/src/features/group/offline";
import { inviteFriendsToGroupAction } from "@/src/server/actions/groups";
import { listFriendsAction } from "@/src/server/actions/social";

type Friend = { id: string; name: string | null; photoUrl: string | null };

function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Elegir amigos (se siguen los dos) e invitarlos al grupo, sin código. Los que ya están van al final y no se tocan. */
export function InviteFriendsList({ groupId, memberIds, onDone }: { groupId: string; memberIds: string[]; onDone(): void }) {
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sending, startSending] = useTransition();
  const members = useMemo(() => new Set(memberIds), [memberIds]);

  useEffect(() => {
    let alive = true;
    void listFriendsAction().then((r) => {
      if (!alive) return;
      if (r.ok) setFriends(r.data);
      else {
        setFailed(true);
        toast.error(r.error);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return (friends ?? []).filter((f) => !q || normalize(f.name ?? "").includes(q)).sort((a, b) => Number(members.has(a.id)) - Number(members.has(b.id)));
  }, [friends, query, members]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  if (failed) return <p className="text-ui-sm text-fg-muted">No pudimos cargar a tus amigos.</p>;
  if (!friends)
    return (
      <div className="flex justify-center py-6 text-fg-muted">
        <Spinner />
      </div>
    );
  if (!friends.length)
    return (
      <div className="text-ui-sm">
        <p className="font-bold">Todavía no tenés amigos</p>
        <p className="mt-0.5 text-fg-muted">Cuando vos y otra persona se sigan mutuamente, aparece acá.</p>
      </div>
    );
  return (
    <>
      <SearchInput label="Buscar entre tus amigos" placeholder="Buscar por nombre" value={query} onChange={setQuery} />
      {visible.length ? (
        <ul className="mt-2 grid grid-cols-1 gap-2">
          {visible.map((f) => {
            const who = toWho(f);
            const isMember = members.has(f.id);
            const checked = selected.has(f.id);
            return (
              <li key={f.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={isMember}
                  onClick={() => toggle(f.id)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl text-left disabled:opacity-60"
                >
                  <span aria-hidden className="flex">
                    <Avatar who={who} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-ui-sm break-words">{who.name}</b>
                    {isMember ? <span className="block text-ui-xs text-fg-muted">Ya está en el grupo</span> : null}
                  </span>
                  {isMember ? null : (
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-[9px]",
                        checked ? "bg-primary text-on-primary" : "bg-well shadow-[inset_0_0_0_2px_var(--color-outline)]"
                      )}
                    >
                      {checked ? <Icon name="check" size={18} /> : null}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-3 text-ui-sm text-fg-muted">Ningún amigo se llama así.</p>
      )}
      <Button
        variant="secondary"
        fullWidth
        className="mt-3"
        pending={sending}
        disabled={selected.size === 0}
        onClick={() =>
          startSending(async () => {
            if (toastResult(await orOffline(inviteFriendsToGroupAction(groupId, [...selected])))) onDone();
          })
        }
      >
        {selected.size ? `Invitar (${selected.size})` : "Elegí a quién invitar"}
      </Button>
    </>
  );
}

/** La lista sola en una hoja. En la página del grupo va adentro de `InviteSheet`. */
export function InviteFriendsSheet({ groupId, open, onClose, memberIds = [] }: { groupId: string; open: boolean; onClose(): void; memberIds?: string[] }) {
  return (
    <Sheet open={open} onClose={onClose} title="Tus amigos de la app">
      {open ? <InviteFriendsList groupId={groupId} memberIds={memberIds} onDone={onClose} /> : null}
    </Sheet>
  );
}
