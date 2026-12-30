"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Icon, IconButton, Sheet } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { hasProfile, toWho } from "@/src/lib/person";
import type { FeedItem } from "@/src/server/social/feed";
import type { ReactionSummary } from "@/src/server/social/reaction-types";
import { activityDetail } from "./activity-view";
import { ReactionBar } from "./ReactionBar";

/** Las fotos de un entrenamiento, enteras (sin recortar), con sus reacciones y el paso al perfil. */
export function ActivityPhotoSheet({
  item,
  reactions,
  onReactions,
  reactionAction,
  viewer,
  viewerTz,
  open,
  onClose,
}: {
  item: FeedItem;
  reactions: ReactionSummary;
  onReactions: (summary: ReactionSummary) => void;
  reactionAction?: React.ComponentProps<typeof ReactionBar>["action"];
  viewer: { id: string; name: string | null };
  viewerTz: string;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const who = toWho(item.user, viewer.id);
  const name = who.you ? "Vos" : who.name;
  const photo = item.photos[index];
  const last = item.photos.length - 1;

  return (
    <Sheet open={open} onClose={onClose} title={`${name}: ${item.title}`}>
      {open && photo ? (
        <div className="grid grid-cols-1 gap-3">
          <p className="-mt-2 text-ui-xs text-fg-muted">{activityDetail(item, new Date(), viewerTz)}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- fotos externas (R2), sin optimizador */}
          <img src={photo.url} alt={who.you ? `Tu foto ${index + 1}` : `Foto ${index + 1} de ${who.name}`} className="aspect-square w-full rounded-card bg-well object-contain" />
          {last > 0 ? (
            <div className="flex items-center justify-center gap-4">
              <IconButton icon="chevron-left" label="Foto anterior" disabled={index === 0} onClick={() => setIndex(index - 1)} />
              <p aria-live="polite" className="text-ui-sm">
                {index + 1} de {last + 1}
              </p>
              <IconButton icon="chevron-right" label="Foto siguiente" disabled={index === last} onClick={() => setIndex(index + 1)} />
            </div>
          ) : null}
          <ReactionBar activityId={item.activityId} initial={reactions} viewer={viewer} own={who.you} action={reactionAction} onChange={onReactions} />
          {hasProfile(item.user) ? (
            <button type="button" onClick={() => closeSheetThen(() => router.push(who.you ? "/profile" : `/u/${who.id}`))} className="flex min-h-14 items-center gap-3 text-left text-ui-sm font-semibold">
              <Avatar who={who} size="sm" />
              <span className="min-w-0 flex-1">{who.you ? "Ver tu perfil" : `Ver el perfil de ${who.name}`}</span>
              <Icon name="chevron-right" size={20} />
            </button>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}
