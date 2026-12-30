"use client";
import Link from "next/link";
import { cn } from "@/src/components/ui/cn";
import { Icon } from "@/src/components/ui/Icon";
import { useUnread } from "./unread";

/** La campana, con cuántas notificaciones sin ver. Abre `/notifications`. */
export function Bell({ className }: { className?: string }) {
  const unread = useUnread();
  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notificaciones, ${unread} sin ver` : "Notificaciones"}
      className={cn(
        "relative grid size-[min(3rem,15vw)] shrink-0 place-items-center rounded-2xl text-fg active:bg-surface-2",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg",
        className
      )}
    >
      <Icon name="bell" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          data-testid="notification-count"
          className="absolute right-[3px] top-[5px] grid h-[min(1.25rem,24px)] min-w-[min(1.25rem,24px)] place-items-center rounded-[10px] bg-primary px-[5px] text-ui-xs font-extrabold leading-none text-on-primary ring-[3px] ring-bg"
          // Con la letra grande no tapa la campana.
          style={{ fontSize: "min(0.8125rem, 16px)" }}
        >
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
