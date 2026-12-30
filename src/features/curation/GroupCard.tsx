"use client";
import { useState } from "react";
import { Card, ConfirmDanger, IconButton, InlineNotice, Pill, Sheet, SheetOption, toastResult } from "@/src/components/ui";
import { EQUIPMENT_LABEL } from "@/src/features/exercises/types";
import { plural } from "@/src/lib/plural";
import { aliasGroupAction, analyzeCurationGroupAction, ignoreGroupAction } from "@/src/server/actions/curation";
import { AliasSheet } from "./AliasSheet";
import type { CatalogOption, CurationGroupView, MuscleOption, SuggestionView } from "./types";

export type RunExclusive = <T>(fn: () => Promise<T>) => Promise<T | undefined>;

type SheetName = "menu" | "alias" | "merge" | "ignore";

/** Un grupo de ejercicios que probablemente son el mismo; lo que se puede hacer va en su "⋯". */
export function GroupCard({
  group,
  suggestion,
  catalog,
  muscles,
  aiEnabled,
  busy,
  run,
  onPromote,
}: {
  group: CurationGroupView;
  suggestion: SuggestionView | null;
  catalog: CatalogOption[];
  muscles: MuscleOption[];
  aiEnabled: boolean;
  /** Hay una acción en curso en la pantalla: se deshabilitan todas. */
  busy: boolean;
  run: RunExclusive;
  /** Navega: cierra la hoja antes. */
  onPromote(): void;
}) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [target, setTarget] = useState<CatalogOption | null>(null);
  const [done, setDone] = useState(false);
  /** Cada hoja cierra solo la suya: el aviso de cierre del menú llega cuando la siguiente ya está abierta. */
  const close = (name: SheetName) => () => setSheet((now) => (now === name ? null : now));
  const s = suggestion?.suggestion ?? null;
  const ids = group.members.map((m) => m.id);
  const title = group.members[0].name;
  const others = group.names.filter((n) => n !== title);
  const muscleName = (slug: string) => muscles.find((m) => m.slug === slug)?.name ?? slug;
  const mixed = new Set(group.members.map((m) => m.measureType)).size > 1;
  const targetMixed = !!target && group.members.some((m) => m.measureType !== target.measureType);

  const ignore = () =>
    run(async () => {
      if (toastResult(await ignoreGroupAction({ exerciseIds: ids }))) setDone(true);
      close("ignore")();
    });
  const merge = () =>
    run(async () => {
      if (!target) return;
      if (toastResult(await aliasGroupAction({ groupKey: group.key, exerciseIds: ids, targetExerciseId: target.id }))) setDone(true);
      close("merge")();
    });

  return (
    <Card
      as="li"
      className={done ? "opacity-60" : undefined}
      title={title}
      right={<IconButton icon="more" label={`Opciones de ${title}`} aria-haspopup="dialog" className="-mr-2" disabled={busy || done} onClick={() => setSheet("menu")} />}
    >
      {others.length ? <p className="mt-1 text-ui-xs break-words">También: {others.join(" · ")}</p> : null}
      <p className="mt-1.5 text-ui-sm text-on-tone">
        {plural(group.usage.users, "persona", "personas")} · {plural(group.usage.routines, "rutina", "rutinas")} ·{" "}
        {plural(group.usage.workouts, "entrenamiento", "entrenamientos")}
      </p>
      <p className="mt-0.5 text-ui-xs text-on-tone">Creado por {group.creators.map((c) => c.name).join(", ")}</p>
      {group.status === "resurfaced" || group.aiCount > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {group.status === "resurfaced" ? <Pill>Volvió: más usuarios</Pill> : null}
          {group.aiCount > 0 ? <Pill>{plural(group.aiCount, "creado con IA", "creados con IA")}</Pill> : null}
        </div>
      ) : null}
      {mixed ? (
        <InlineNotice kind="danger" className="mt-2.5">
          El grupo mezcla ejercicios por repeticiones y por tiempo.
        </InlineNotice>
      ) : null}
      {s ? (
        <div className="mt-2.5 border-t border-surface-3 pt-2.5 text-ui-sm">
          <p>
            <b>La IA sugiere:</b>{" "}
            {s.decision === "promote"
              ? `Pasar al catálogo como “${s.data.name}”. ${EQUIPMENT_LABEL[s.data.equipment]} · ${s.data.muscles.map((m) => `${muscleName(m.muscleSlug)} ${m.percentage}%`).join(" · ")}`
              : s.decision === "alias_of"
                ? `Es sinónimo de “${s.target.name}”.`
                : `Ignorar. ${s.reason}`}
          </p>
          {suggestion?.stale ? <p className="mt-1 text-ui-xs text-on-tone">Desactualizada: el grupo cambió.</p> : null}
        </div>
      ) : null}

      <Sheet open={sheet === "menu"} onClose={close("menu")} title={title}>
        <div className="-mx-3 grid grid-cols-1 gap-2">
          {aiEnabled ? (
            <SheetOption
              detail="Sugiere qué hacer con este grupo"
              onClick={() => {
                close("menu")();
                void run(async () => toastResult(await analyzeCurationGroupAction(group.key)));
              }}
            >
              Analizar con IA
            </SheetOption>
          ) : null}
          <SheetOption
            detail="Se crea el ejercicio oficial"
            onClick={onPromote}
          >
            Pasar al catálogo
          </SheetOption>
          <SheetOption detail="Ya existe con otro nombre" onClick={() => setSheet("alias")}>
            Unir como sinónimo
          </SheetOption>
          <SheetOption detail="Sale de la lista" onClick={() => setSheet("ignore")}>
            Ignorar
          </SheetOption>
        </div>
      </Sheet>
      <AliasSheet
        open={sheet === "alias"}
        onClose={close("alias")}
        catalog={catalog}
        suggestedId={s?.decision === "alias_of" ? s.target.id : null}
        onPick={(t) => {
          setTarget(t);
          setSheet("merge");
        }}
      />
      <ConfirmDanger
        open={sheet === "merge"}
        title={`¿Unir en “${target?.name ?? ""}”?`}
        description={
          <>
            <p>Sus rutinas e historial pasan a ese ejercicio y se avisa a quienes lo crearon. No se puede deshacer.</p>
            {targetMixed ? (
              <InlineNotice kind="danger" className="mt-3">
                “{target?.name}” se mide distinto que alguno de estos ejercicios: por repeticiones o por tiempo.
              </InlineNotice>
            ) : null}
          </>
        }
        confirmLabel="Unir"
        safeLabel="Cancelar"
        pending={busy}
        onConfirm={() => void merge()}
        onClose={close("merge")}
      />
      <ConfirmDanger
        open={sheet === "ignore"}
        title="¿Ignorar este grupo?"
        description="No vuelve a aparecer hasta que lo usen más personas."
        confirmLabel="Ignorar"
        safeLabel="Dejarlo"
        pending={busy}
        onConfirm={() => void ignore()}
        onClose={close("ignore")}
      />
    </Card>
  );
}
