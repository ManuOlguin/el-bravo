"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/src/components/ui/cn";
import { Icon } from "@/src/components/ui/Icon";
import { TrainButton } from "@/src/features/train/TrainButton";
import { TrainSheet } from "@/src/features/train/TrainSheet";
import { HOME, NAV_ITEMS, isRoot, type NavItem } from "./nav-items";
import { useSection } from "./useSection";

const itemBase =
  "flex min-h-13 min-w-0 flex-col items-center justify-end gap-[3px] rounded-xl text-[min(0.8125rem,15px,4.3vw)] leading-[1.3] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg";

function TabItem({ item, active, pathname }: { item: NavItem; active: boolean; pathname: string | null }) {
  return (
    <Link
      href={item.href}
      // Entre pestañas se reemplaza; desde Inicio se apila, para que atrás vuelva a él como estaba. Desde una interna también,
      // y `lib/nav` la deja sobre Inicio: atrás no vuelve a la interna.
      replace={isRoot(pathname) && pathname !== HOME}
      aria-current={active ? "page" : undefined}
      className={cn(itemBase, active ? "font-bold text-fg" : "font-semibold text-fg-muted")}
      onClick={(e) => {
        // Tocar la pestaña en la que ya estás sube al principio.
        if (pathname !== item.href) return;
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      <span className={cn("grid h-[min(2rem,40px)] w-[min(3.25rem,16.25vw)] place-items-center rounded-2xl", active && "bg-surface-3")}>
        <Icon name={item.icon} filled={active && item.icon !== "stats"} />
      </span>
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  );
}

/** La barra de abajo, solo en celulares. Va adentro de `BottomStack`. */
export function BottomNav({ flat }: { flat: boolean }) {
  const pathname = usePathname();
  const section = useSection();
  const [training, setTraining] = useState(false);
  return (
    <>
      <nav aria-label="Navegación principal" className="pb-safe sm:hidden">
        <div className="mx-auto grid max-w-screen-sm grid-cols-5 items-end px-[6px] pt-2">
          {NAV_ITEMS.map((item) =>
            item.primary ? (
              <TrainButton key={item.id} flat={flat} className={cn(itemBase, "group font-semibold text-fg-muted")} onOpen={() => setTraining(true)} />
            ) : (
              <TabItem key={item.id} item={item} active={item.id === section} pathname={pathname} />
            )
          )}
        </div>
      </nav>
      {/* Fuera del menú: la hoja no es navegación entre secciones. */}
      <TrainSheet open={training} onClose={() => setTraining(false)} />
    </>
  );
}
