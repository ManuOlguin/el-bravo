"use client";

import Link from "next/link";
import { Flame } from "@/src/components/game";
import { Avatar, cn, Icon, LinkButton } from "@/src/components/ui";
import { firstName } from "@/src/features/profile/labels";
import { FollowButton } from "@/src/features/social/FollowButton";
import { personName, toWho } from "@/src/lib/person";
import { markReadAction } from "@/src/server/actions/notifications";
import type { NotificationView } from "@/src/server/notifications/queries";
import { highlight, relativeTime } from "./format";
import { isInvitation, notificationMark, type NotificationMark } from "./mark";

/** Evento global para que la campana refresque el contador cuando algo se marca como leído. */
export const NOTIFICATIONS_CHANGED = "elbravo:notifications-changed";
export function emitNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}

function MarkIcon({ mark, size }: { mark: NotificationMark; size: number }) {
  if (mark.kind === "emoji") return mark.emoji;
  if (mark.kind === "flame") return <Flame size={size} />;
  return <Icon name={mark.kind === "clock" ? "clock" : mark.kind === "up" ? "arrow-up" : "bell"} size={size} />;
}

const sealTone: Partial<Record<NotificationMark["kind"], string>> = { flame: "tone-orange", clock: "tone-blue", up: "tone-blue" };

/** La cara de quien lo hizo, con el dibujo en la esquina; sin persona, el dibujo solo. */
function Seal({ item }: { item: NotificationView }) {
  const mark = notificationMark(item);
  if (!item.actor)
    return (
      <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", sealTone[mark.kind] ?? "bg-surface-3")}>
        <MarkIcon mark={mark} size={26} />
      </span>
    );
  return (
    <span aria-hidden className="relative shrink-0">
      <Avatar who={toWho(item.actor)} size="md" />
      {mark.kind === "none" ? null : (
        <span className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full bg-bg text-ui-xs">
          <MarkIcon mark={mark} size={16} />
        </span>
      )}
    </span>
  );
}

/**
 * Una notificación. Las no leídas llevan fondo y punto. Al tocarla se marca como leída (en segundo
 * plano) y navega a su `href`. El botón de la derecha va fuera del link.
 */
export function NotificationItem({
  item,
  tz,
  now,
  onRead,
  follow,
}: {
  item: NotificationView;
  tz: string;
  now: Date;
  onRead?: (id: string) => void;
  /** Para "Fulano empezó a seguirte": con esto aparece el botón. */
  follow?: { isFollowing: boolean };
}) {
  function handleClick() {
    if (!item.read) {
      onRead?.(item.id);
      // Si no se pudo marcar, no molesta: la notificación se abre igual y vuelve a figurar como nueva.
      markReadAction(item.id).then(emitNotificationsChanged, () => undefined);
    }
  }

  return (
    <li className={cn("flex min-h-18 flex-wrap items-center gap-3 rounded-card py-3 pr-4 pl-3", !item.read && "bg-surface-2")}>
      <Link
        href={item.href}
        onClick={handleClick}
        className="flex min-h-12 min-w-[min(12rem,100%)] flex-1 flex-wrap items-center gap-x-3.5 gap-y-2 rounded-2xl focus-visible:ring-2 focus-visible:ring-fg focus-visible:outline-none"
      >
        <Seal item={item} />
        <span className="min-w-[min(7rem,60%)] flex-1">
          <span className="block text-ui-sm break-words">{highlight(item.title, item.emphasis).map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}</span>
          {item.body ? <span className="mt-0.5 line-clamp-2 text-ui-xs text-fg-muted [overflow-wrap:anywhere]">{item.body}</span> : null}
          <time dateTime={item.createdAt} className="mt-0.5 block text-ui-xs text-fg-muted" suppressHydrationWarning>
            {relativeTime(item.createdAt, now, tz)}
          </time>
        </span>
        {item.read ? null : (
          <span className="size-2.5 shrink-0 rounded-full bg-fg">
            <span className="sr-only">Nuevo</span>
          </span>
        )}
      </Link>
      {isInvitation(item) ? (
        <LinkButton variant="secondary" size="sm" className="ml-auto" href={item.href} onClick={handleClick} aria-label="Ver la invitación">
          Ver
        </LinkButton>
      ) : null}
      {item.type === "new_follower" && item.actor && follow ? (
        <FollowButton userId={item.actor.id} userName={firstName(personName(item.actor))} isFollowing={follow.isFollowing} size="sm" inList />
      ) : null}
    </li>
  );
}
