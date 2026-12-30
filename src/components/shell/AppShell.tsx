"use client";
import { usePathname } from "next/navigation";
import { DraftOwnerContext } from "@/src/features/workout/draft-owner";
import { LiveWorkoutBanner } from "@/src/features/workout/LiveWorkoutBanner";
import { useNavHistory } from "@/src/lib/nav/back";
import { cn } from "@/src/components/ui/cn";
import { BottomStack, useBottomInset, useHasBar } from "./BottomStack";
import { HOME, TABS, isRoot, isShellHidden } from "./nav-items";
import { TopBar, type ShellUser } from "./TopBar";
import { UnreadProvider } from "./UnreadProvider";
import { useSection } from "./useSection";

/** Aire entre el final del contenido y la pila. El (+) sobresale 26 px. */
const BOTTOM_GAP = 28;

/**
 * Armazón de la app: cabecera de las raíces, contenido y la pila de abajo.
 * Una pantalla de tarea no lleva barra ni menú: se sale con la flecha, que sabe preguntar.
 * Sin usuario, o en las pantallas de auth, solo envuelve el contenido.
 */
export function AppShell({ user, children }: { user: ShellUser | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const inset = useBottomInset();
  const bar = useHasBar();
  useNavHistory(HOME, TABS);
  // Acá y no solo en la barra: una pantalla sin barra también anota su pestaña para la siguiente.
  useSection();

  if (!user || isShellHidden(pathname)) return <main className="min-h-dvh">{children}</main>;

  return (
    <DraftOwnerContext value={user.id}>
      <UnreadProvider initialCount={user.unreadNotifications ?? 0}>
        {bar && <TopBar />}
        {/* Sin TopBar, esto cubre la barra de estado del teléfono y PageHeader se pega debajo. */}
        {!isRoot(pathname) && <div aria-hidden="true" className={cn("sticky top-0 z-30 bg-bg pt-safe", bar && "sm:hidden")} />}
        <main
          className={cn("mx-auto w-full max-w-screen-sm px-4 pt-4 sm:max-w-screen-md sm:pb-10", bar ? "pb-28" : "pb-10")}
          // Hasta medir la pila valen las clases.
          style={inset > 0 ? { paddingBottom: inset + BOTTOM_GAP } : undefined}
        >
          {children}
        </main>
        <LiveWorkoutBanner />
        <BottomStack />
      </UnreadProvider>
    </DraftOwnerContext>
  );
}
