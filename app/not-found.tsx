import type { Metadata } from "next";
import { LinkButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col justify-center">
      <EmptyState
        as="h1"
        pose="search"
        title="No encontramos esta página"
        description="Puede que el link esté mal o que ya no exista."
        action={
          <LinkButton size="lg" fullWidth href="/home">
            Volver al inicio
          </LinkButton>
        }
      />
    </div>
  );
}
