"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Button, LinkButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Lo que se ve cuando una pantalla no cargó. Sin red lo dice, y no ofrece contarlo: no se podría enviar. */
export function ErrorScreen({ onRetry }: { onRetry(): void }) {
  const pathname = usePathname();
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );

  return (
    <div className="flex min-h-[60dvh] flex-col justify-center">
      <EmptyState
        as="h1"
        pose="fall"
        title={online ? "Algo salió mal" : "Sin conexión"}
        description={online ? "No pudimos cargar esta pantalla. Probá de nuevo en un rato." : "Cuando vuelva, tocá Reintentar."}
        action={
          <>
            <Button size="lg" fullWidth onClick={onRetry}>
              Reintentar
            </Button>
            <LinkButton variant="secondary" size="lg" fullWidth href="/home">
              Ir al inicio
            </LinkButton>
            {online ? (
              <LinkButton variant="plain" size="sm" fullWidth href={`/help/report?from=${encodeURIComponent(pathname)}`}>
                Contanos este problema
              </LinkButton>
            ) : null}
          </>
        }
      />
    </div>
  );
}
