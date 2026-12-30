"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Button, EmptyState, PageHeader, toastResult } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { analyzeTopGroupsAction } from "@/src/server/actions/curation";
import { GroupCard } from "./GroupCard";
import { PromoteForm } from "./PromoteForm";
import type { CatalogOption, CurationGroupView, MuscleOption, SuggestionView } from "./types";

const PATH = "/admin/ejercicios";

/** Curaduría: grupos de ejercicios propios con su uso y la sugerencia de la IA; el admin decide. */
export function CurationScreen({
  groups,
  suggestions,
  catalog,
  muscles,
  aiEnabled,
}: {
  groups: CurationGroupView[];
  suggestions: Record<string, SuggestionView>;
  catalog: CatalogOption[];
  muscles: MuscleOption[];
  aiEnabled: boolean;
}) {
  const router = useRouter();
  // "Pasar al catálogo" va en la dirección (el id de un ejercicio del grupo): así el atrás del teléfono vuelve a la lista.
  const promoting = useSearchParams().get("promover");
  const target = promoting ? groups.find((g) => g.members.some((m) => m.id === promoting)) : undefined;

  // Una sola acción a la vez en toda la pantalla: evita llamadas dobles a la IA (cuestan) y aplicaciones cruzadas.
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // el estado `busy` es asíncrono: el ref frena toques dobles en el mismo tick
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setBusy(true);
    try {
      return await fn();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (target) {
    const s = suggestions[target.key]?.suggestion;
    return <PromoteForm key={target.key} group={target} suggestion={s?.decision === "promote" ? s.data : null} muscles={muscles} busy={busy} run={run} parent={PATH} />;
  }

  return (
    <>
      <PageHeader title="Curaduría" parent="/settings" />
      {groups.length === 0 ? (
        <EmptyState pose="search" as="h2" title="No hay nada para curar" description="Cuando la gente cree ejercicios propios, aparecen acá." />
      ) : (
        <div className="grid grid-cols-1 gap-3">
          <p className="px-1 text-ui-sm text-fg-muted">Ejercicios que creó la gente, los más usados primero.</p>
          {aiEnabled ? (
            <Button variant="secondary" fullWidth pending={busy} onClick={() => void run(async () => toastResult(await analyzeTopGroupsAction()))}>
              Analizar con IA los 20 más usados
            </Button>
          ) : (
            <p className="px-1 text-ui-sm text-fg-muted">La IA no está configurada. Podés decidir a mano.</p>
          )}
          <ul className="grid grid-cols-1 gap-3" aria-label="Grupos de ejercicios">
            {groups.map((g) => (
              <GroupCard
                key={g.key + (suggestions[g.key]?.updatedAt ?? "")}
                group={g}
                suggestion={suggestions[g.key] ?? null}
                catalog={catalog}
                muscles={muscles}
                aiEnabled={aiEnabled}
                busy={busy}
                run={run}
                onPromote={() => closeSheetThen(() => router.push(`${PATH}?promover=${g.members[0].id}`))}
              />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
