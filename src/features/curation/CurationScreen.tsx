"use client";
import { useRef, useState } from "react";
import { Button, Card, EmptyState, toastResult } from "@/src/components/ui";
import { analyzeTopGroupsAction } from "@/src/server/actions/curation";
import { GroupCard } from "./GroupCard";
import type { CatalogOption, CurationGroupView, MuscleOption, SuggestionView } from "./types";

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
  // Una sola acción a la vez en toda la pantalla: evita llamadas dobles a la IA (cuestan) y aplicaciones cruzadas.
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // el estado `busy` es asíncrono: el ref frena clics dobles en el mismo tick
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

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={<span className="text-xl">✨</span>}
        title="No hay nada para curar"
        description="Cuando la gente cree ejercicios propios, van a aparecer acá agrupados por nombre."
      />
    );
  }
  return (
    <div className="space-y-3">
      {aiEnabled ? (
        <Button variant="secondary" fullWidth disabled={busy} pending={busy} onClick={() => void run(async () => toastResult(await analyzeTopGroupsAction()))}>
          Analizar con IA los 20 más usados
        </Button>
      ) : (
        <Card className="text-sm text-fg-muted">La IA no está configurada (falta OPENAI_API_KEY): podés promover, marcar sinónimos o ignorar a mano.</Card>
      )}
      <ul className="space-y-3" aria-label="Grupos de ejercicios">
        {groups.map((g) => (
          <li key={g.key}>
            <GroupCard
              key={g.key + (suggestions[g.key]?.updatedAt ?? "")}
              group={g}
              suggestion={suggestions[g.key] ?? null}
              catalog={catalog}
              muscles={muscles}
              aiEnabled={aiEnabled}
              busy={busy}
              run={run}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
