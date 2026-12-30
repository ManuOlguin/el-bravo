"use client";

import { useState, useTransition } from "react";
import { Button, EmptyState, Section, toast } from "@/src/components/ui";
import { listNotificationsAction, markAllReadAction, markReadAction } from "@/src/server/actions/notifications";
import { followingAmongAction } from "@/src/server/actions/social";
import type { NotificationView } from "@/src/server/notifications/queries";
import { groupByDay } from "./format";
import { NotificationItem, emitNotificationsChanged } from "./NotificationItem";
import { forgetReadHere, markReadHere, readTogether, withReadHere } from "./read-here";

const PAGE = 20;
const newFollowers = (items: NotificationView[]) => items.flatMap((i) => (i.type === "new_follower" && i.actor ? [i.actor.id] : []));

/** Lista paginada de `/notifications`, agrupada por día. */
export function NotificationsList({
  initialItems,
  initialCursor,
  initialFollowing,
  tz,
}: {
  initialItems: NotificationView[];
  initialCursor: string | null;
  /** De quienes te empezaron a seguir en esta página, a cuáles seguís. */
  initialFollowing: string[];
  tz: string;
}) {
  const [items, setItems] = useState(() => withReadHere(initialItems));
  const [cursor, setCursor] = useState(initialCursor);
  // Solo quienes se pudieron consultar llevan botón: mejor sin botón que con uno que miente.
  const [follows, setFollows] = useState(() => new Map(newFollowers(initialItems).map((id) => [id, initialFollowing.includes(id)])));
  const [now] = useState(() => new Date());
  const [loading, startLoading] = useTransition();
  const [marking, startMarking] = useTransition();
  const unread = items.some((i) => !i.read);

  function loadMore() {
    startLoading(async () => {
      try {
        const r = await listNotificationsAction(cursor);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        const ids = newFollowers(r.data.items).filter((id) => !follows.has(id));
        const f = ids.length ? await followingAmongAction(ids) : null;
        if (f?.ok) setFollows((prev) => new Map([...prev, ...ids.map((id) => [id, f.data.includes(id)] as const)]));
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...r.data.items.filter((i) => !seen.has(i.id))];
        });
        setCursor(r.data.nextCursor);
      } catch {
        toast.error("No pudimos conectarnos. Probá de nuevo.");
      }
    });
  }

  /** En segundo plano, mientras se abre. Si no se pudo marcar, no molesta: al volver figura como nueva. */
  function markOne(item: NotificationView) {
    const ids = readTogether(items, item);
    markReadHere(ids);
    setItems(withReadHere);
    markReadAction(item.id).then(
      (r) => (r.ok ? emitNotificationsChanged() : forgetReadHere(ids)),
      () => forgetReadHere(ids)
    );
  }

  function markAll() {
    startMarking(async () => {
      try {
        const r = await markAllReadAction();
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        markReadHere(items.map((i) => i.id));
        setItems(withReadHere);
        emitNotificationsChanged();
      } catch {
        toast.error("No pudimos conectarnos. Probá de nuevo.");
      }
    });
  }

  if (items.length === 0)
    return <EmptyState pose="wave" title="Nada nuevo por ahora" description="Cuando alguien reaccione a lo tuyo, te siga o te pase, lo ves acá." />;

  return (
    <div className="grid grid-cols-1 gap-3">
      {groupByDay(items, now, tz).map((g, n) => (
        <Section
          key={g.day}
          title={g.label}
          className="[&>div:first-child]:flex-wrap"
          action={
            n === 0 && unread ? (
              <Button variant="plain" size="sm" className="px-1" pending={marking} onClick={markAll}>
                Marcar todas como leídas
              </Button>
            ) : null
          }
        >
          <ul className="grid grid-cols-1 gap-2">
            {g.items.map((item) => {
              const isFollowing = item.actor ? follows.get(item.actor.id) : undefined;
              return (
                <NotificationItem
                  key={item.id}
                  item={item}
                  tz={tz}
                  now={now}
                  onRead={markOne}
                  follow={isFollowing === undefined ? undefined : { isFollowing }}
                />
              );
            })}
          </ul>
        </Section>
      ))}
      {cursor ? (
        <Button variant="secondary" fullWidth pending={loading} onClick={loadMore}>
          Ver más
        </Button>
      ) : items.length > PAGE ? (
        <p className="text-center text-ui-xs text-fg-muted">No hay más notificaciones.</p>
      ) : null}
    </div>
  );
}
