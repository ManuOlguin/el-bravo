"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NOTIFICATIONS_CHANGED } from "@/src/features/notifications/NotificationItem";
import { unreadCountAction } from "@/src/server/actions/notifications";
import { UnreadContext } from "./unread";

const POLL_MS = 60_000;

/**
 * Cuenta las notificaciones sin ver. Arranca con el valor del layout (servidor) y se refresca al navegar,
 * al volver a la pestaña del navegador, cuando algo se marca como leído y cada 60 s con la pestaña visible.
 */
export function UnreadProvider({ initialCount, children }: { initialCount: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    const refresh = () =>
      void unreadCountAction().then((r) => {
        if (!cancelled && r.ok) setCount(r.data);
      });
    const start = () => {
      if (!timer && document.visibilityState === "visible") timer = setInterval(refresh, POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return stop();
      refresh();
      start();
    };
    refresh();
    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [pathname]);

  return <UnreadContext.Provider value={count}>{children}</UnreadContext.Provider>;
}
