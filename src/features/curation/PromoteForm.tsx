"use client";
import { useEffect, useId, useRef, useState } from "react";
import { BottomSlot, useTaskScreen } from "@/src/components/shell/BottomStack";
import { Button, Card, ConfirmDanger, Field, InlineNotice, Input, PageHeader, Segmented, Select, Switch, Textarea, toastResult } from "@/src/components/ui";
import { EQUIPMENT, EQUIPMENT_LABEL, type Equipment, type MeasureType } from "@/src/features/exercises/types";
import { MuscleShareEditor, type MuscleShare } from "@/src/features/exercises/MuscleShareEditor";
import { useBack, useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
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

/** Pasar un grupo al catálogo: los datos del ejercicio oficial, ya completados con la sugerencia. */
export function PromoteForm({
  group,
  suggestion,
  muscles,
  busy,
  run,
  parent,
}: {
  group: CurationGroupView;
  suggestion: CatalogExerciseData | null;
  muscles: MuscleOption[];
  busy: boolean;
  run: RunExclusive;
  /** A dónde vuelve al terminar. */
  parent: string;
}) {
  useTaskScreen(true);
  const leaveTo = useLeaveTo();
  const id = useId();
  const form = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [d, setD] = useState(() => initialPromoteData(group, suggestion));
  const [shares, setShares] = useState<MuscleShare[]>(() =>
    d.muscles.flatMap((m) => {
      const found = muscles.find((o) => o.slug === m.muscleSlug);
      return found ? [{ muscleId: found.id, percentage: m.percentage }] : [];
    })
  );
  const [stepsText, setStepsText] = useState(() => d.steps.join("\n"));
  const now = JSON.stringify([d, shares, stepsText]);
  const [initial] = useState(now);
  const [asking, setAsking] = useState(false);
  const back = useBack(parent);
  useLeaveGuard(now !== initial && !done, () => setAsking(true));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof CatalogExerciseData>(k: K, v: CatalogExerciseData[K]) => setD((x) => ({ ...x, [k]: v }));
  const err = (k: string) => Object.entries(errors).find(([key]) => key === `data.${k}` || key.startsWith(`data.${k}.`))?.[1][0] ?? null;
  const mixed = group.members.some((m) => m.measureType !== d.measureType);

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  const submit = () =>
    run(async () => {
      const slugOf = new Map(muscles.map((m) => [m.id, m.slug]));
      const data = {
        ...d,
        nameEn: d.nameEn?.trim() || null,
        muscles: shares.map((s) => ({ muscleSlug: slugOf.get(s.muscleId) ?? "", percentage: s.percentage })),
        steps: stepsText.split("\n").map((x) => x.trim()).filter(Boolean),
      };
      const r = await promoteGroupAction({ groupKey: group.key, exerciseIds: group.members.map((m) => m.id), data });
      setConfirming(false);
      setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      if (!toastResult(r)) return;
      setDone(true);
      leaveTo(parent);
    });

  return (
    <>
      <PageHeader title="Pasar al catálogo" parent={parent} />
      <div ref={form} className="grid grid-cols-1 gap-4">
        <p className="px-1 text-ui-sm text-fg-muted">Se unen los ejercicios del grupo en uno oficial. Los textos quedan “en revisión”.</p>
        <Field label="Nombre" htmlFor={`${id}-name`} error={err("name")}>
          <Input value={d.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Nombre en inglés" htmlFor={`${id}-en`} hint="Si querés." error={err("nameEn")}>
          <Input value={d.nameEn ?? ""} onChange={(e) => set("nameEn", e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Equipamiento" htmlFor={`${id}-eq`} error={err("equipment")}>
          <Select value={d.equipment} onChange={(e) => set("equipment", e.target.value as Equipment)}>
            {EQUIPMENT.map((x) => (
              <option key={x} value={x}>
                {EQUIPMENT_LABEL[x]}
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <p className="mb-1.5 text-ui-sm font-semibold">Se mide por</p>
          <Segmented<MeasureType>
            label="Se mide por"
            value={d.measureType}
            onChange={(v) => set("measureType", v)}
            options={[
              { id: "reps", label: "Repeticiones" },
              { id: "duration", label: "Tiempo" },
            ]}
          />
        </div>
        {mixed ? <InlineNotice kind="danger">Algunos ejercicios del grupo se miden distinto: sus series pueden quedar vacías.</InlineNotice> : null}
        <Switch checked={d.tracksWeight} onChange={(v) => set("tracksWeight", v)} label="Usa peso" />
        <Card as="section" title="Músculos">
          <div className="mt-2">
            <MuscleShareEditor id={`${id}-muscles`} value={shares} onChange={setShares} muscles={muscles} error={err("muscles")} />
            {err("muscles") ? (
              <p role="alert" className="mt-1.5 text-ui-xs text-danger-text">
                {err("muscles")}
              </p>
            ) : null}
          </div>
        </Card>
        <Field label="Descripción" htmlFor={`${id}-desc`} hint="Una oración." error={err("description")}>
          <Textarea rows={2} value={d.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Pasos" htmlFor={`${id}-steps`} hint="Uno por renglón, de 3 a 5. El último empieza con “Evitá:”." error={err("steps")}>
          <Textarea rows={5} value={stepsText} onChange={(e) => setStepsText(e.target.value)} />
        </Field>
      </div>
      <BottomSlot slot="save">
        <Button size="lg" fullWidth pending={busy || done} onClick={() => setConfirming(true)}>
          Pasar al catálogo
        </Button>
      </BottomSlot>
      <ConfirmDanger
        open={confirming}
        title={`¿Pasar “${d.name.trim()}” al catálogo?`}
        description="Sus rutinas e historial pasan al oficial y se avisa a quienes lo crearon. No se puede deshacer."
        confirmLabel="Pasar al catálogo"
        safeLabel="Seguir revisando"
        pending={busy}
        onConfirm={() => void submit()}
        onClose={() => setConfirming(false)}
      />
      <ConfirmDanger
        open={asking}
        title="¿Salir sin guardar?"
        description="Lo que cambiaste acá se pierde. El grupo sigue en la lista."
        confirmLabel="Salir sin guardar"
        safeLabel="Seguir revisando"
        pending={busy}
        onConfirm={back}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
