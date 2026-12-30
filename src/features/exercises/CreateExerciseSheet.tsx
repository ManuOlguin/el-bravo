"use client";
import { useRef, useState, useTransition } from "react";
import { Button, cn, Field, Icon, InlineNotice, Input, Segmented, Select, Sheet, Switch, toast } from "@/src/components/ui";
import { createExerciseAction } from "@/src/server/actions/exercises";
import { MainMuscleField } from "./MainMuscleField";
import { isValidShare, sharesFor } from "./muscle-share";
import { MuscleShareEditor, type MuscleShare } from "./MuscleShareEditor";
import { EQUIPMENT, EQUIPMENT_LABEL, type CatalogEntry, type Equipment, type MeasureType } from "./types";
import { upsertCatalogEntry, useExerciseCatalog } from "./useExerciseCatalog";

type Props = {
  open: boolean;
  onClose(): void;
  initialName?: string;
  /** `existed`: no se creó, se eligió "Usar «…»". */
  onCreated(ex: CatalogEntry, existed: boolean): void;
};

/** Crear un ejercicio propio. Alcanza con el nombre y el músculo principal; repartir entre varios es aparte. */
export function CreateExerciseSheet({ open, onClose, initialName, onCreated }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Nuevo ejercicio">
      {open && <CreateExerciseForm initialName={initialName} onClose={onClose} onCreated={onCreated} />}
    </Sheet>
  );
}

type Errors = { name?: string; muscles?: string; equipment?: string };

function CreateExerciseForm({ initialName, onClose, onCreated }: Omit<Props, "open">) {
  const { catalog, muscles, loading, refresh } = useExerciseCatalog();
  const [name, setName] = useState(initialName ?? "");
  const [measureType, setMeasureType] = useState<MeasureType>("reps");
  const [equipment, setEquipment] = useState<Equipment>("other");
  const [tracksWeight, setTracksWeight] = useState(true);
  const [main, setMain] = useState<string | null>(null);
  /** El reparto entre varios músculos. `null` = plegado: vale el principal. */
  const [split, setSplit] = useState<MuscleShare[] | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [existing, setExisting] = useState<{ id: string; name: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);

  const toggleSplit = () => {
    setErrors((e) => ({ ...e, muscles: undefined }));
    if (!split) return setSplit(sharesFor(main, null));
    if (split.length) setMain(split.reduce((a, b) => (b.percentage > a.percentage ? b : a)).muscleId);
    setSplit(null);
  };

  const submit = () => {
    const shares = sharesFor(main, split);
    const next: Errors = {
      name: name.trim().length < 2 ? "Poné un nombre de al menos 2 letras." : undefined,
      muscles: !shares.length
        ? "Elegí el músculo principal."
        : !isValidShare(shares.map((s) => s.percentage))
          ? "Los porcentajes tienen que sumar 100%."
          : undefined,
    };
    setErrors(next);
    setExisting(null);
    setFailure(null);
    if (next.name) nameRef.current?.focus();
    if (next.name || next.muscles) return;
    startTransition(async () => {
      let r: Awaited<ReturnType<typeof createExerciseAction>>;
      try {
        r = await createExerciseAction({ name, measureType, equipment, tracksWeight, muscles: shares });
      } catch {
        // Sin conexión, sesión vencida o respuesta inesperada: la hoja queda abierta con lo escrito.
        setFailure("No pudimos guardar el ejercicio. Revisá tu conexión.");
        return;
      }
      if (r.ok) {
        toast.success(r.message ?? "Ejercicio creado");
        upsertCatalogEntry(r.data.exercise);
        refresh();
        onCreated(r.data.exercise, false);
        onClose();
        return;
      }
      if ("existing" in r) {
        setExisting(r.existing);
        setErrors({ name: "Ya hay un ejercicio con ese nombre." });
        nameRef.current?.focus();
        return;
      }
      const f = r.fieldErrors ?? {};
      setErrors({ name: f.name?.[0], muscles: f.muscles?.[0], equipment: f.equipment?.[0] });
      setFailure(r.error);
    });
  };

  const known = existing && catalog.find((e) => e.id === existing.id);

  return (
    <form
      className="grid grid-cols-1 gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div>
        <Field label="Nombre" htmlFor="new-exercise-name" error={errors.name}>
          <Input
            ref={nameRef}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setExisting(null);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            placeholder="Ej.: Plancha con toque de hombro"
            maxLength={100}
            autoComplete="off"
          />
        </Field>
        {known ? (
          <Button
            variant="secondary"
            fullWidth
            className="mt-2"
            onClick={() => {
              onCreated(known, true);
              onClose();
            }}
          >
            Usar «{known.name}»
          </Button>
        ) : null}
      </div>

      <div>
        <p className="mb-1.5 text-ui-sm font-semibold">Se mide por</p>
        <Segmented<MeasureType>
          label="Se mide por"
          value={measureType}
          onChange={(m) => {
            setMeasureType(m);
            setTracksWeight(m === "reps");
          }}
          options={[
            { id: "reps", label: "Repeticiones" },
            { id: "duration", label: "Tiempo" },
          ]}
        />
      </div>

      <Field label="Equipamiento" htmlFor="new-exercise-equipment" error={errors.equipment}>
        <Select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
          {EQUIPMENT.map((eq) => (
            <option key={eq} value={eq}>
              {EQUIPMENT_LABEL[eq]}
            </option>
          ))}
        </Select>
      </Field>

      <Switch
        checked={tracksWeight}
        onChange={setTracksWeight}
        label="¿Usa peso?"
        description={tracksWeight ? "Vas a anotar los kilos de cada serie" : "Sin kilos en las series"}
      />

      {loading ? (
        <p className="text-ui-sm text-fg-muted">Cargando músculos</p>
      ) : (
        <div>
          {split ? null : (
            <MainMuscleField
              value={main}
              onChange={(id) => {
                setMain(id);
                setErrors((x) => ({ ...x, muscles: undefined }));
              }}
              muscles={muscles}
              error={errors.muscles}
            />
          )}
          <button type="button" aria-expanded={!!split} onClick={toggleSplit} className="flex min-h-12 w-full items-center gap-2.5 text-left text-ui-sm font-semibold">
            <span className="min-w-0 flex-1">Repartir entre varios músculos</span>
            <Icon name="chevron-down" size={20} className={cn("shrink-0 text-fg-muted", split && "rotate-180")} />
          </button>
          {split ? (
            <>
              <MuscleShareEditor
                id="new-exercise-muscles"
                value={split}
                onChange={(v) => {
                  setSplit(v);
                  setErrors((x) => ({ ...x, muscles: undefined }));
                }}
                muscles={muscles}
                error={errors.muscles}
              />
              {errors.muscles ? (
                <p role="alert" className="mt-1.5 text-ui-xs text-danger-text">
                  {errors.muscles}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      {failure ? <InlineNotice kind="danger">{failure}</InlineNotice> : null}
      <Button type="submit" fullWidth size="lg" pending={pending}>
        Crear ejercicio
      </Button>
    </form>
  );
}
