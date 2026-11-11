"use client";
import { useState } from "react";
import { Button, Card, Pill, Select, Sheet, toastResult, useConfirm } from "@/src/components/ui";
import { EQUIPMENT_LABEL } from "@/src/features/exercises/types";
import { plural } from "@/src/features/season/format";
import { aliasGroupAction, analyzeCurationGroupAction, ignoreGroupAction } from "@/src/server/actions/curation";
import { PromoteForm } from "./PromoteForm";
import type { CatalogOption, CurationGroupView, MuscleOption, SuggestionView } from "./types";

export type RunExclusive = <T>(fn: () => Promise<T>) => Promise<T | undefined>;

export function GroupCard({
  group,
  suggestion,
  catalog,
  muscles,
  aiEnabled,
  busy,
  run,
}: {
  group: CurationGroupView;
  suggestion: SuggestionView | null;
  catalog: CatalogOption[];
  muscles: MuscleOption[];
  aiEnabled: boolean;
  /** Hay una acción en curso en la pantalla: se deshabilitan todas. */
  busy: boolean;
  run: RunExclusive;
}) {
  const confirm = useConfirm();
  const [promoting, setPromoting] = useState(false);
  const [done, setDone] = useState(false);
  const s = suggestion?.suggestion ?? null;
  const [aliasTarget, setAliasTarget] = useState(s?.decision === "alias_of" ? s.target.id : "");
  const ids = group.members.map((m) => m.id);
  const users = group.usage.users;
  const muscleName = (slug: string) => muscles.find((m) => m.slug === slug)?.name ?? slug;
  const disabled = busy || done;
  const mixed = new Set(group.members.map((m) => m.measureType)).size > 1;
  const target = catalog.find((c) => c.id === aliasTarget);
  const targetMixed = !!target && group.members.some((m) => m.measureType !== target.measureType);

  const ignore = () =>
    run(async () => {
      const yes = await confirm({ title: "¿Ignorar este grupo?", description: "Deja de aparecer hasta que lo usen más personas.", confirmLabel: "Ignorar" });
      if (yes && toastResult(await ignoreGroupAction({ exerciseIds: ids }))) setDone(true);
    });

  const merge = () =>
    run(async () => {
      if (!target) return;
      const yes = await confirm({
        title: `¿Fusionar en «${target.name}»?`,
        description: `Se van a fusionar ${plural(ids.length, "ejercicio", "ejercicios")} de ${plural(users, "usuario", "usuarios")} en «${target.name}». Sus nombres quedan como sinónimos y se avisa a quienes los crearon. No se puede deshacer.`,
        confirmLabel: "Fusionar",
        danger: true,
      });
      if (yes && toastResult(await aliasGroupAction({ groupKey: group.key, exerciseIds: ids, targetExerciseId: target.id }))) setDone(true);
    });

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-bold">{group.names.join(" · ")}</h2>
        {group.status === "resurfaced" && <Pill tone="gold">Volvió: más usuarios</Pill>}
        {group.aiCount > 0 && <Pill tone="primary">✨ {group.aiCount} con IA</Pill>}
      </div>
      <p className="text-sm text-fg-muted">
        {plural(users, "usuario", "usuarios")} · {plural(group.usage.routines, "rutina", "rutinas")} · {plural(group.usage.workouts, "entrenamiento", "entrenamientos")}
      </p>
      <p className="text-xs text-fg-subtle">Creado por: {group.creators.map((c) => c.name ?? "Sin nombre").join(", ")}</p>
      {mixed && <p className="text-xs text-gold">Ojo: el grupo mezcla ejercicios por repeticiones y por tiempo.</p>}

      {s && (
        <div className="space-y-1 rounded-xl bg-surface-2 p-3 text-sm">
          <p className="font-semibold">
            Sugerencia de la IA{suggestion?.stale && <span className="font-normal text-fg-muted"> (desactualizada: el grupo cambió)</span>}
          </p>
          {s.decision === "promote" && (
            <p>
              Promover como «{s.data.name}» · {EQUIPMENT_LABEL[s.data.equipment]} · {s.data.muscles.map((m) => `${muscleName(m.muscleSlug)} ${m.percentage} %`).join(", ")}
            </p>
          )}
          {s.decision === "alias_of" && <p>Es sinónimo de «{s.target.name}».</p>}
          {s.decision === "skip" && <p>Ignorar: {s.reason}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {aiEnabled && (
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => void run(async () => toastResult(await analyzeCurationGroupAction(group.key)))}>
            Analizar con IA
          </Button>
        )}
        <Button size="sm" disabled={disabled} onClick={() => setPromoting(true)}>
          Promover…
        </Button>
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => void ignore()}>
          Ignorar
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Select aria-label={`Es sinónimo de (grupo ${group.names[0]})`} value={aliasTarget} disabled={disabled} onChange={(e) => setAliasTarget(e.target.value)}>
            <option value="">Es sinónimo de…</option>
            {catalog.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <Button size="sm" variant="secondary" disabled={disabled || !aliasTarget} onClick={() => void merge()}>
          Fusionar
        </Button>
      </div>
      {targetMixed && <p className="text-xs text-gold">Ojo: «{target?.name}» se mide distinto que alguno de estos ejercicios (repeticiones o tiempo).</p>}

      <Sheet open={promoting} onClose={() => setPromoting(false)} title="Promover al catálogo">
        <PromoteForm
          group={group}
          suggestion={s?.decision === "promote" ? s.data : null}
          muscles={muscles}
          disabled={busy || done}
          run={run}
          onDone={() => {
            setDone(true);
            setPromoting(false);
          }}
        />
      </Sheet>
    </Card>
  );
}
