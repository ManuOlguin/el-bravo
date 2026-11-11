"use client";
import { useId, useState } from "react";
import { Button, Field, Input, Select, Switch, Textarea, toastResult, useConfirm } from "@/src/components/ui";
import { EQUIPMENT, EQUIPMENT_LABEL, type Equipment } from "@/src/features/exercises/types";
import { MuscleShareEditor, type MuscleShare } from "@/src/features/exercises/MuscleShareEditor";
import { plural } from "@/src/features/season/format";
import { promoteGroupAction } from "@/src/server/actions/curation";
import type { CatalogExerciseData } from "@/src/schemas/curation";
import type { CurationGroupView, MuscleOption } from "./types";
import type { RunExclusive } from "./GroupCard";

/** Datos iniciales: la sugerencia de la IA o, si no hay, el ejercicio más usado del grupo (sin textos). */
export function initialPromoteData(group: CurationGroupView, suggestion: CatalogExerciseData | null): CatalogExerciseData {
  if (suggestion) return suggestion;
  const top = group.members[0];
  return {
    name: top.name,
    nameEn: top.nameEn,
    equipment: top.equipment,
    measureType: top.measureType,
    tracksWeight: top.tracksWeight,
    muscles: top.muscles.map((m) => ({ muscleSlug: m.slug, percentage: m.percentage })),
    description: "",
    steps: [],
  };
}

export function PromoteForm({
  group,
  suggestion,
  muscles,
  disabled,
  run,
  onDone,
}: {
  group: CurationGroupView;
  suggestion: CatalogExerciseData | null;
  muscles: MuscleOption[];
  disabled: boolean;
  run: RunExclusive;
  onDone(): void;
}) {
  const id = useId();
  const confirm = useConfirm();
  const [d, setD] = useState(() => initialPromoteData(group, suggestion));
  const [shares, setShares] = useState<MuscleShare[]>(() =>
    d.muscles.flatMap((m) => {
      const found = muscles.find((o) => o.slug === m.muscleSlug);
      return found ? [{ muscleId: found.id, percentage: m.percentage }] : [];
    })
  );
  const [stepsText, setStepsText] = useState(() => d.steps.join("\n"));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof CatalogExerciseData>(k: K, v: CatalogExerciseData[K]) => setD((x) => ({ ...x, [k]: v }));
  const err = (k: string) => Object.entries(errors).find(([key]) => key === `data.${k}` || key.startsWith(`data.${k}.`))?.[1][0] ?? null;
  const mixed = group.members.some((m) => m.measureType !== d.measureType);

  const submit = () =>
    run(async () => {
      const yes = await confirm({
        title: `¿Promover «${d.name.trim()}» al catálogo?`,
        description: `Se van a fusionar ${plural(group.members.length, "ejercicio", "ejercicios")} de ${plural(group.usage.users, "usuario", "usuarios")} en «${d.name.trim()}». Sus rutinas e historial pasan al oficial y se avisa a quienes los crearon. No se puede deshacer.`,
        confirmLabel: "Promover",
        danger: true,
      });
      if (!yes) return;
      const slugOf = new Map(muscles.map((m) => [m.id, m.slug]));
      const data = {
        ...d,
        nameEn: d.nameEn?.trim() || null,
        muscles: shares.map((s) => ({ muscleSlug: slugOf.get(s.muscleId) ?? "", percentage: s.percentage })),
        steps: stepsText.split("\n").map((x) => x.trim()).filter(Boolean),
      };
      const r = await promoteGroupAction({ groupKey: group.key, exerciseIds: group.members.map((m) => m.id), data });
      setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      if (toastResult(r)) onDone();
    });

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-fg-muted">
        Se crea el ejercicio oficial y se fusionan {plural(group.members.length, "ejercicio propio", "ejercicios propios")}: sus rutinas e historial pasan al oficial y se
        avisa a quienes los crearon. Los textos quedan «en revisión».
      </p>
      <Field label="Nombre" htmlFor={`${id}-name`} error={err("name")}>
        <Input id={`${id}-name`} value={d.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label="Nombre en inglés" htmlFor={`${id}-en`} hint="Opcional." error={err("nameEn")}>
        <Input id={`${id}-en`} value={d.nameEn ?? ""} onChange={(e) => set("nameEn", e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Equipamiento" htmlFor={`${id}-eq`}>
          <Select id={`${id}-eq`} value={d.equipment} onChange={(e) => set("equipment", e.target.value as Equipment)}>
            {EQUIPMENT.map((x) => (
              <option key={x} value={x}>
                {EQUIPMENT_LABEL[x]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Se mide por" htmlFor={`${id}-mt`}>
          <Select id={`${id}-mt`} value={d.measureType} onChange={(e) => set("measureType", e.target.value as "reps" | "duration")}>
            <option value="reps">Repeticiones</option>
            <option value="duration">Tiempo</option>
          </Select>
        </Field>
      </div>
      {mixed && <p className="text-xs text-gold">Ojo: algunos ejercicios del grupo se miden distinto; sus series pueden quedar vacías.</p>}
      <Switch checked={d.tracksWeight} onChange={(v) => set("tracksWeight", v)} label="Usa peso" />

      <Field label="Músculos" htmlFor={`${id}-muscles`} error={err("muscles")}>
        <MuscleShareEditor id={`${id}-muscles`} value={shares} onChange={setShares} muscles={muscles} error={err("muscles")} />
      </Field>

      <Field label="Descripción" htmlFor={`${id}-desc`} hint="Una oración." error={err("description")}>
        <Textarea id={`${id}-desc`} rows={2} value={d.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <Field label="Pasos" htmlFor={`${id}-steps`} hint="Uno por renglón, de 3 a 5 (o ninguno). El último empieza con «Evitá:»." error={err("steps")}>
        <Textarea id={`${id}-steps`} rows={5} value={stepsText} onChange={(e) => setStepsText(e.target.value)} />
      </Field>
      <Button type="submit" fullWidth size="lg" disabled={disabled}>
        Promover al catálogo
      </Button>
    </form>
  );
}
