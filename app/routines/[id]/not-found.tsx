import type { Metadata } from "next";
import { EmptyState, LinkButton, PageHeader } from "@/src/components/ui";

export const metadata: Metadata = { title: "Rutina" };

export default function RoutineNotFound() {
  return (
    <>
      <PageHeader title="Rutina" parent="/routines" />
      <EmptyState
        tone="green"
        pose="search"
        as="h2"
        title="No encontramos esta rutina"
        description="Puede que la hayan borrado o que sea privada."
        action={
          <LinkButton fullWidth href="/routines">
            Ver mis rutinas
          </LinkButton>
        }
      />
    </>
  );
}
