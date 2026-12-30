"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/src/components/ui/cn";
import { Icon } from "@/src/components/ui/Icon";
import { Bell } from "./Bell";
import { Logo } from "./Logo";
import { NAV_ITEMS, isRoot } from "./nav-items";
import { useSection } from "./useSection";

/** `unreadNotifications` lo carga el layout para la campana. */
export type ShellUser = { id: string; name: string | null; photoUrl: string | null; unreadNotifications?: number; timezone?: string };

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg";

/**
 * Cabecera de las cuatro raíces: logotipo, campana y engranaje, también en Perfil. En las demás pantallas del
 * celular manda `PageHeader` y esta no se ve. Desde `sm:` está en toda pantalla con barra, con el menú.
 * Los topes en `vw` son para la letra grande: a tamaño normal no actúan.
 */
export function TopBar() {
  const pathname = usePathname();
  const section = useSection();
  return (
    <header className={cn("sticky top-0 z-30 bg-bg pt-safe", !isRoot(pathname) && "hidden sm:block")}>
      <div className="mx-auto flex min-h-[60px] w-full max-w-screen-md items-center gap-2 pl-[min(1.25rem,6vw)] pr-[min(0.875rem,4vw)] sm:min-h-14 sm:px-4">
        <Link href="/home" aria-label="El Bravo, ir a Inicio" className={cn("inline-flex min-h-11 shrink-0 items-center rounded-lg", focus)}>
          <Logo />
        </Link>

        <nav aria-label="Navegación principal" className="ml-3 hidden min-w-0 flex-1 items-center gap-1 sm:flex">
          {NAV_ITEMS.map((item) => {
            const active = item.id === section;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-2xl px-3 text-ui-sm font-semibold transition-colors duration-100",
                  focus,
                  item.primary
                    ? "bg-primary font-bold text-on-primary"
                    : active
                      ? "bg-surface-3 text-fg"
                      : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center">
          <Bell />
          <Link
            href="/settings"
            aria-label="Ajustes"
            className={cn("grid size-[min(3rem,15vw)] shrink-0 place-items-center rounded-2xl text-fg active:bg-surface-2", focus)}
          >
            <Icon name="gear" />
          </Link>
        </div>
      </div>
    </header>
  );
}
