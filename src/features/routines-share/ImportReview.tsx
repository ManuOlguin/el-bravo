"use client";
import { useState } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, Field, Input, PageHeader, Pill, Select } from "@/src/components/ui";
import { ExercisePicker } from "@/src/features/exercises/ExercisePicker";
import { MuscleShareEditor, type MuscleShare } from "@/src/features/exercises/MuscleShareEditor";
import { isValidShare } from "@/src/features/exercises/muscle-share";
import { normalize } from "@/src/features/exercises/search";
import { EQUIPMENT, EQUIPMENT_LABEL, type CatalogEntry, type Equipment } from "@/src/features/exercises/types";
import { useExerciseCatalog } from "@/src/features/exercises/useExerciseCatalog";
import { plural } from "@/src/lib/plural";
import type { ImportDraft, ImportItem, NewExerciseDraft } from "./types";
import { newExerciseFromName } from "./match";

/** Ejercicio del catálogo que ya se llama así (nombre, inglés o alias): crear otro igual no tiene sentido. */
function existingWithName(name: string, catalog: CatalogEntry[]): CatalogEntry | null {
  const q = normalize(name);
  if (!q) return null;
  return catalog.find((e) => normalize(e.name) === q || (e.nameEn && normalize(e.nameEn) === q) || e.aliases.some((a) => normalize(a) === q)) ?? null;
}

/** Revisión previa al editor: qué se encontró y qué es nuevo; cambiar el ejercicio asociado o renombrar el nuevo. */
export function ImportReview({
  draft,
  onChange,
  onBack,
  onContinue,
  continueLabel = "Continuar",
  continuePending = false,
  usedIn,
}: {
  draft: ImportDraft;
  onChange(d: ImportDraft): void;
  onBack(): void;
  onContinue(): void;
  continueLabel?: string;
  continuePending?: boolean;
  usedIn?: Record<string, string[]>;
}) {
  const { catalog, muscles } = useExerciseCatalog();
  const [picking, setPicking] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(draft.items.flatMap((i) => (i.match.kind === "new" && i.match.draft.source === "ai" ? [i.key] : [])))
  );
  const toggleExpanded = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const setItem = (key: string, patch: (i: ImportItem) => ImportItem) =>
    onChange({ ...draft, items: draft.items.map((i) => (i.key === key ? patch(i) : i)) });
  // El mismo ejercicio nuevo puede aparecer en varios ítems (mismo tempId): renombrarlo los cambia a todos.
  const updateNew = (tempId: string, patch: Partial<NewExerciseDraft>) =>
    onChange({
      ...draft,
      items: draft.items.map((i) =>
        i.match.kind === "new" && i.match.draft.tempId === tempId ? { ...i, match: { kind: "new", draft: { ...i.match.draft, ...patch } } } : i
      ),
    });
  const invalidName = (i: ImportItem) => i.match.kind === "new" && i.match.draft.name.trim().length < 2;
  const duplicateOf = (i: ImportItem) => (i.match.kind === "new" && !invalidName(i) ? existingWithName(i.match.draft.name, catalog) : null);
  const bySlug = new Map(muscles.map((m) => [m.slug, m]));
  const byId = new Map(muscles.map((m) => [m.id, m]));
  const toShares = (d: NewExerciseDraft): MuscleShare[] =>
    d.muscles.flatMap((m) => {
      const found = bySlug.get(m.muscleSlug);
      return found ? [{ muscleId: found.id, percentage: m.percentage }] : [];
    });
  const fromShares = (shares: MuscleShare[]): NewExerciseDraft["muscles"] =>
    shares.flatMap((s) => {
      const found = byId.get(s.muscleId);
      return found ? [{ muscleSlug: found.slug, percentage: s.percentage }] : [];
    });
  // Sin músculos es válido (se puede completar después); con músculos, tienen que sumar 100. Solo cuentan los que
  // existen en el catálogo (un slug desconocido de la IA no se ve en el editor ni se guarda): no pueden trabar el "Continuar".
  const invalidMuscles = (i: ImportItem) => {
    if (i.match.kind !== "new") return false;
    const shares = toShares(i.match.draft);
    return shares.length > 0 && !isValidShare(shares.map((m) => m.percentage));
  };
  const nameError = (i: ImportItem) =>
    invalidName(i)
      ? "Poné un nombre de al menos 2 letras."
      : duplicateOf(i)
        ? "Ya existe: cambiá el nombre o elegilo con «Cambiar ejercicio»."
        : undefined;
  const hasInvalid = draft.items.some((i) => nameError(i) !== undefined || invalidMuscles(i));
  const news = new Set(draft.items.flatMap((i) => (i.match.kind === "new" ? [i.match.draft.tempId] : []))).size;

  const pickingItem = draft.items.find((i) => i.key === picking);
  const lost = draft.unparsedLines;

  return (
    <>
      <PageHeader title="Revisá los ejercicios" parent="/routines" onBack={onBack} />
      <div className="grid grid-cols-1 gap-3">
        <p className="text-ui-sm text-fg-muted">
          {news
            ? `${plural(news, "ejercicio nuevo se va", "ejercicios nuevos se van")} a crear al guardar.`
            : "Encontramos todos los ejercicios."}
        </p>
        {lost.length > 0 ? (
          <Card as="section" tone="orange" title={lost.length === 1 ? "No pudimos leer esta línea" : "No pudimos leer estas líneas"}>
            <ul className="mt-1.5 grid grid-cols-1 gap-1 text-ui-sm">
              {lost.map((line, n) => (
                <li key={n} className="break-words">
                  «{line}»
                </li>
              ))}
            </ul>
            <p className="mt-1 text-ui-xs text-on-tone">
              {lost.length === 1 ? "Agregala en el editor si hace falta." : "Agregalas en el editor si hacen falta."}
            </p>
          </Card>
        ) : null}
        <ul className="grid grid-cols-1 gap-3" aria-label="Ejercicios importados">
          {draft.items.map((i) => {
            const match = i.match;
            const open = expanded.has(i.key);
            return (
              <Card as="li" key={i.key}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-[min(8rem,100%)] flex-1 text-ui-xs break-words text-fg-muted">
                    Decía: «{i.sourceName}» · {plural(i.sets.length, "serie", "series")}
                    {usedIn?.[i.key]?.length ? ` · En: ${usedIn[i.key].join(", ")}` : ""}
                  </p>
                  {match.kind === "found" ? <Pill>Encontrado</Pill> : <Pill className="bg-orange text-on-orange">Nuevo</Pill>}
                </div>
                {match.kind === "found" ? (
                  <h2 className="mt-1.5 font-title text-ui-md break-words">{match.exercise.name}</h2>
                ) : (
                  <>
                    <Field label="Nombre" htmlFor={`${i.key}-name`} error={nameError(i)} className="mt-2">
                      <Input
                        aria-label={`Nombre del ejercicio nuevo «${i.sourceName}»`}
                        value={match.draft.name}
                        maxLength={100}
                        autoComplete="off"
                        onChange={(e) => updateNew(match.draft.tempId, { name: e.target.value })}
                      />
                    </Field>
                    <Button
                      variant="secondary"
                      fullWidth
                      className="mt-2.5"
                      aria-expanded={open}
                      aria-controls={open ? `${i.key}-details` : undefined}
                      onClick={() => toggleExpanded(i.key)}
                    >
                      {open ? "Cerrar músculos y equipo" : "Músculos y equipo"}
                    </Button>
                    {open ? (
                      <div id={`${i.key}-details`} className="mt-3 grid grid-cols-1 gap-3">
                        {match.draft.source === "ai" ? <p className="text-ui-xs text-fg-muted">Lo propone la IA. Podés cambiarlo.</p> : null}
                        <Field label="Equipo" htmlFor={`${i.key}-equipment`}>
                          <Select
                            aria-label={`Equipo de «${match.draft.name}»`}
                            value={match.draft.equipment}
                            onChange={(e) => updateNew(match.draft.tempId, { equipment: e.target.value as Equipment })}
                          >
                            {EQUIPMENT.map((eq) => (
                              <option key={eq} value={eq}>
                                {EQUIPMENT_LABEL[eq]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <div>
                          <p className="mb-1.5 text-ui-sm font-semibold">Músculos</p>
                          <MuscleShareEditor
                            id={`${i.key}-muscles`}
                            value={toShares(match.draft)}
                            onChange={(next) => updateNew(match.draft.tempId, { muscles: fromShares(next) })}
                            muscles={muscles}
                          />
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
                <div className="mt-1.5 -ml-3.5 flex flex-wrap gap-x-2">
                  <Button size="sm" variant="plain" onClick={() => setPicking(i.key)}>
                    Cambiar ejercicio
                  </Button>
                  {match.kind === "found" ? (
                    <Button
                      size="sm"
                      variant="plain"
                      onClick={() =>
                        setItem(i.key, (it) => ({ ...it, match: { kind: "new", draft: newExerciseFromName(it.sourceName, `u${it.key}`, it.sets) } }))
                      }
                    >
                      Es otro ejercicio
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </ul>
        <Button variant="plain" fullWidth onClick={onBack}>
          Volver al paso anterior
        </Button>
      </div>
      <BottomSlot slot="save">
        <Button fullWidth size="lg" disabled={hasInvalid} pending={continuePending} onClick={onContinue}>
          {continueLabel}
        </Button>
      </BottomSlot>
      <ExercisePicker
        open={picking !== null}
        onClose={() => setPicking(null)}
        title="Cambiar ejercicio"
        detail={pickingItem ? `En lugar de «${pickingItem.sourceName}»` : undefined}
        onConfirm={(ex) => {
          const chosen = ex[0];
          if (picking && chosen) setItem(picking, (it) => ({ ...it, match: { kind: "found", exercise: chosen } }));
          setPicking(null);
        }}
      />
    </>
  );
}
