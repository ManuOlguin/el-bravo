"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useHistoryTab } from "@/src/lib/nav/back";
import { sectionFor, type Section } from "./nav-items";

/** La pestaña que marca la pantalla actual. La anota en el historial: así atrás la recupera y la pantalla siguiente la hereda. */
export function useSection(): Section | null {
  const pathname = usePathname();
  const [from, setTab] = useHistoryTab();
  // Con lo que dice el historial en ese momento, y solo al cambiar de pantalla: con atrás, `from` cambia antes que
  // `pathname`, y se anotaría la pestaña de la pantalla que se deja en la entrada a la que se llega.
  useEffect(() => setTab((noted) => sectionFor(pathname, noted)), [pathname, setTab]);
  return sectionFor(pathname, from);
}
