"use client";

import { useState } from "react";
import { ActivityCard } from "@/src/components/game";
import { CategoryIcon } from "@/src/features/workout/CategoryIcon";
import { hasProfile, toWho } from "@/src/lib/person";
import type { FeedItem } from "@/src/server/social/feed";
import { ActivityPhotoSheet } from "./ActivityPhotoSheet";
import { activityDetail } from "./activity-view";
import { PublicNoteBubble } from "./PublicNoteBubble";
import { ReactionBar } from "./ReactionBar";

/** Un entrenamiento en "Tus amigos". Rinde un `li`. */
export function FriendActivityCard({
  item,
  viewer,
  viewerTz,
  points,
  reactionAction,
}: {
  item: FeedItem;
  viewer: { id: string; name: string | null };
  viewerTz: string;
  points?: number | null;
  /** Solo para demos (/dev/ui): reemplaza la Server Action de reacciones. */
  reactionAction?: React.ComponentProps<typeof ReactionBar>["action"];
}) {
  const [now] = useState(() => new Date());
  const [photoOpen, setPhotoOpen] = useState(false);
  // La tarjeta y la hoja muestran las mismas reacciones: lo que se toca en la hoja vuelve a armar la barra de la tarjeta.
  const [shared, setShared] = useState({ version: 0, reactions: item.reactions });
  const who = toWho(item.user, viewer.id);
  const cover = item.photos[0];

  return (
    <ActivityCard
      who={who}
      title={item.title}
      icon={<CategoryIcon slug={item.categorySlug} size={20} />}
      detail={activityDetail(item, now, viewerTz)}
      points={points}
      // A todo el ancho de la tarjeta, la miniatura (400 px) se ve pixelada.
      photo={cover ? { src: cover.url, count: item.photos.length, onOpen: () => setPhotoOpen(true) } : undefined}
      milestone={item.metWeek ? { kind: "constancy", text: who.you ? "Cumpliste tu semana" : "Cumplió su semana" } : undefined}
      href={`/workout/${item.activityId}`}
      profileHref={hasProfile(item.user) ? (who.you ? "/profile" : `/u/${who.id}`) : undefined}
      reactions={
        <>
          <PublicNoteBubble text={item.publicNote} />
          <ReactionBar
            key={shared.version}
            activityId={item.activityId}
            initial={shared.reactions}
            viewer={viewer}
            own={who.you}
            action={reactionAction}
            onChange={(reactions) => setShared((s) => ({ ...s, reactions }))}
          />
          {cover ? (
            <ActivityPhotoSheet
              item={item}
              reactions={shared.reactions}
              onReactions={(reactions) => setShared((s) => ({ version: s.version + 1, reactions }))}
              reactionAction={reactionAction}
              viewer={viewer}
              viewerTz={viewerTz}
              open={photoOpen}
              onClose={() => setPhotoOpen(false)}
            />
          ) : null}
        </>
      }
    />
  );
}
