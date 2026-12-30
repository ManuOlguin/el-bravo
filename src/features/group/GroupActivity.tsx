"use client";

import { Fragment, useState, useTransition } from "react";
import { ActivityCard } from "@/src/components/game";
import { Avatar, Button, Card, EmptyState, Section, toast } from "@/src/components/ui";
import { PublicNoteBubble } from "@/src/features/social/PublicNoteBubble";
import { ReactionBar } from "@/src/features/social/ReactionBar";
import { openedLine } from "@/src/features/season/results-view";
import type { OpenedBy } from "@/src/features/season/types";
import { hasProfile, toWho } from "@/src/lib/person";
import { formatDateTime, formatDuration } from "@/src/lib/time";
import { loadGroupFeedAction } from "./actions";
import { WeekMetRow } from "./WeekMetRow";
import { InviteSheet } from "./InviteSheet";
import { joinNote } from "./join-note";
import { orOffline } from "./offline";
import type { GroupFeedItem, GroupFeedPage } from "./page-data";

const FIRST = 3;

/** Los entrenamientos del grupo: los tres últimos, y el resto a pedido. */
export function GroupActivity({
  groupId,
  groupName,
  memberIds,
  initial,
  viewer,
  timezone,
  canInvite,
  isAdmin,
  openedBy,
}: {
  groupId: string;
  groupName: string;
  memberIds: string[];
  initial: GroupFeedPage;
  viewer: { id: string; name: string | null };
  /** La zona de quien mira. */
  timezone: string;
  canInvite: boolean;
  isAdmin: boolean;
  /** Quién vio los resultados antes de publicarlos. */
  openedBy: OpenedBy | null;
}) {
  // Lo que se cargó a pedido va aparte: al volver a pedir la pantalla, lo nuevo aparece arriba.
  const [more, setMore] = useState<GroupFeedItem[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [all, setAll] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [pending, start] = useTransition();

  const seen = new Set(initial.items.map((i) => i.id));
  const items = [...initial.items, ...more.filter((i) => !seen.has(i.id))];
  const next = cursor === undefined ? initial.nextCursor : cursor;

  function loadMore() {
    start(async () => {
      const r = await orOffline(loadGroupFeedAction(groupId, next));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setMore((prev) => {
        const have = new Set(prev.map((i) => i.id));
        return [...prev, ...r.data.items.filter((i) => !have.has(i.id))];
      });
      setCursor(r.data.nextCursor);
    });
  }

  const alone = memberIds.length === 1;
  return (
    <Section title="Actividad">
      {openedBy ? <p className="mb-3 px-1 text-ui-sm text-fg-muted wrap-anywhere">{openedLine(openedBy)}</p> : null}
      {initial.joins?.length ? (
        <ul aria-label="Quiénes entraron" className="mb-3 grid grid-cols-1 gap-3">
          {initial.joins.map((j) => (
            <Card as="li" key={j.user.id} className="flex items-center gap-3">
              <span aria-hidden className="flex">
                <Avatar who={toWho(j.user, viewer.id)} size="md" />
              </span>
              <p className="min-w-0 flex-1 text-ui-sm wrap-anywhere">{joinNote(j, viewer.id)}</p>
            </Card>
          ))}
        </ul>
      ) : null}
      {items.length ? (
        <ul className="grid grid-cols-1 gap-3">
          {(all ? items : items.slice(0, FIRST)).map((item) => {
            const photo = item.photoUrl ?? item.thumbUrl; // a todo el ancho: la miniatura se ve pixelada
            return (
              <Fragment key={item.id}>
                {item.week ? <WeekMetRow who={toWho(item.user, viewer.id)} week={item.week} /> : null}
                <ActivityCard
                who={toWho(item.user, viewer.id)}
                title={item.title}
                detail={`${formatDuration(item.durationMinutes)}, ${formatDateTime(new Date(item.startedAt), timezone)}`}
                points={item.points}
                pointsLabel={item.seasonName ?? undefined}
                photo={photo ? { src: photo } : undefined}
                href={`/workout/${item.id}`}
                profileHref={hasProfile(item.user) ? `/u/${item.user.id}` : undefined}
                reactions={
                  <>
                    <PublicNoteBubble text={item.publicNote} />
                    <ReactionBar activityId={item.id} initial={item.reactions} viewer={viewer} own={item.user.id === viewer.id} />
                  </>
                }
                />
              </Fragment>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          pose="lift"
          title="Nadie entrenó todavía"
          description={alone ? "Invitá a tus amigos y registrá tu primer entrenamiento." : "Los entrenamientos del grupo aparecen acá."}
          action={
            alone && canInvite ? (
              <Button variant="secondary" fullWidth onClick={() => setInviting(true)}>
                Invitar
              </Button>
            ) : undefined
          }
        />
      )}
      {!all && items.length > FIRST ? (
        <Button variant="secondary" fullWidth className="mt-3" onClick={() => setAll(true)}>
          Ver toda
        </Button>
      ) : all && next ? (
        <Button variant="secondary" fullWidth className="mt-3" pending={pending} onClick={loadMore}>
          Cargar más
        </Button>
      ) : null}
      {canInvite ? <InviteSheet open={inviting} onClose={() => setInviting(false)} groupId={groupId} groupName={groupName} memberIds={memberIds} isAdmin={isAdmin} /> : null}
    </Section>
  );
}
