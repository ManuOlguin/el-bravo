"use client";
import { Fragment, useEffect, useReducer, useRef, useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, Field, InlineNotice, Input, PageHeader, Segmented, Sheet, Textarea, toast } from "@/src/components/ui";
import { ExercisePicker, pickedToast } from "@/src/features/exercises";
import { refreshCatalogIfLoaded } from "@/src/features/exercises/useExerciseCatalog";
import { isPendingExerciseId, referencedPending } from "@/src/features/routines-share/match";
import type { NewExerciseDraft } from "@/src/features/routines-share/types";
import { draftFromRoutine, newDraft, toRoutineInput, WorkoutDraftError, type WorkoutAction } from "@/src/features/workout/state";
import { useSort } from "@/src/features/workout/sort";
import { cardSuperset } from "@/src/features/workout/superset";
import { SupersetLink } from "@/src/features/workout/SupersetLink";
import { undoRemoval } from "@/src/features/workout/undo";
import { closeSheetThen, useBack, useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
import type { RoutineForEditor, RoutineVisibility } from "@/src/schemas/routine";
import { createRoutineAction, updateRoutineAction } from "@/src/server/actions/routines";
import { editorReducer, editorSnapshot, invalidText, missingToSave } from "./editor";
import { EditorSheets, type EditorSheet } from "./EditorSheets";
import { RoutineExerciseCard } from "./RoutineExerciseCard";

const NOW = { localDate: "1970-01-01", localTime: "00:00" }; // en modo plan la fecha no se usa
const KEPT = "Lo que escribiste sigue acá.";
const FAILED = { text: `No pudimos guardar. ${KEPT}`, retry: true };

type Props = {
  routine?: RoutineForEditor;
  /** Una rutina importada: es nueva, y sus ejercicios pueden estar sin crear (`pendingExercises`, id `new:<tempId>`). */
  initial?: RoutineForEditor;
  pendingExercises?: NewExerciseDraft[];
  /** Al importar, la flecha vuelve a la revisión en vez de navegar. */
  onBackStep?: () => void;
};

/** Crear, editar o terminar de revisar una rutina importada. */
export function RoutineEditorScreen({ routine, initial, pendingExercises = [], onBackStep }: Props) {
  const [visibility, setVisibility] = useState<RoutineVisibility>(routine?.visibility ?? initial?.visibility ?? "private");
  const [draft, dispatch] = useReducer(editorReducer, undefined, () => {
    const base = routine ?? initial;
    return base ? draftFromRoutine(base, "plan", NOW) : newDraft("plan", NOW);
  });
  // Importada: nada de esto está en el servidor todavía, así que siempre hay algo que perder.
  const [saved] = useState(() => editorSnapshot(draft, visibility));
  const dirty = !!initial || editorSnapshot(draft, visibility) !== saved;

  const [saving, startSave] = useTransition();
  // Guardado: el botón queda quieto y no se pregunta nada más hasta que la pantalla se va.
  const [done, setDone] = useState(false);
  /** Hay un guardado en camino o ya hecho: otro crearía una segunda rutina. Es un ref porque se lee antes de volver a dibujar. */
  const sent = useRef(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<{ text: string; retry: boolean } | null>(null);
  const [sheet, setSheet] = useState<EditorSheet | null>(null);
  const { sortOf, dialog: sortDialog } = useSort(draft.exercises, dispatch);
  const [picker, setPicker] = useState<{ replace: string | null } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  const parent = routine ? `/routines/${routine.id}` : "/routines";
  const leaveTo = useLeaveTo();
  const back = useBack(parent);
  const [asking, setAsking] = useState(false);
  const ask = () => setAsking(true);
  useLeaveGuard(dirty && !done, ask);
  const leaveWithoutSaving = () => (onBackStep ? closeSheetThen(onBackStep) : back());

  // El catálogo en memoria se vuelve a pedir al salir: una server action antes de navegar cuelga la cola del router.
  const createdExercises = useRef(false);
  useEffect(
    () => () => {
      if (createdExercises.current) refreshCatalogIfLoaded();
    },
    []
  );

  const missing = missingToSave(draft);
  const showErrors = (fieldErrors: Record<string, string[]>) => {
    setErrors(fieldErrors);
    if (fieldErrors.name) nameRef.current?.focus();
  };

  const save = () => {
    if (sent.current) return;
    if (missing) {
      toast.error(`Para guardar falta ${missing}.`);
      (draft.routineName.trim() ? addRef : nameRef).current?.focus();
      return;
    }
    let input;
    try {
      input = toRoutineInput(draft);
    } catch (e) {
      if (!(e instanceof WorkoutDraftError)) throw e;
      setFailure({ text: invalidText(e.fieldErrors, draft) ?? e.message, retry: false });
      showErrors(e.fieldErrors);
      return;
    }
    setErrors({});
    setFailure(null);
    const newExercises = referencedPending(pendingExercises, input.exercises.map((e) => e.exerciseId));
    const body = { ...input, visibility, ...(newExercises.length ? { newExercises } : {}) };
    sent.current = true;
    startSave(async () => {
      try {
        const r = routine ? await updateRoutineAction(routine.id, body) : await createRoutineAction(body);
        if (!r.ok) {
          sent.current = false;
          // Lo que no valida vuelve a fallar igual: hay que corregirlo, no reintentar.
          const invalid = invalidText(r.fieldErrors, draft);
          setFailure(invalid ? { text: invalid, retry: false } : { text: `${r.error} ${KEPT}`, retry: true });
          showErrors(r.fieldErrors ?? {});
          return;
        }
        createdExercises.current = newExercises.length > 0;
        setDone(true);
        toast.success(`Guardaste ${input.name}`);
        leaveTo(parent);
      } catch {
        sent.current = false;
        setFailure(FAILED);
      }
    });
  };

  const undoable = (action: WorkoutAction, message: string) => {
    const undo = undoRemoval(draft, action);
    dispatch(action);
    toast.success(message, undo ? { action: { label: "Deshacer", onClick: () => dispatch(undo) } } : undefined);
  };

  const replacing = draft.exercises.find((e) => e.key === picker?.replace);

  return (
    <>
      <PageHeader
        title={routine ? "Editar rutina" : initial ? "Revisá la rutina importada" : "Nueva rutina"}
        detail={routine?.copiedFromUserName ? `Basada en la rutina de ${routine.copiedFromUserName}` : undefined}
        parent={parent}
        onBack={onBackStep && !done ? ask : undefined}
        action={dirty ? <span className="text-ui-xs text-on-tone">Sin guardar</span> : undefined}
      />

      <Card as="section" tone="green" label="Datos de la rutina">
        <div className="grid grid-cols-1 gap-3.5">
          <Field label="Nombre" htmlFor="r-name" error={errors.name?.[0]}>
            <Input
              ref={nameRef}
              value={draft.routineName}
              onChange={(e) => dispatch({ type: "setField", field: "routineName", value: e.target.value })}
              placeholder="Ej.: Pecho y tríceps"
              maxLength={100}
              autoComplete="off"
            />
          </Field>
          <Field label="Notas (opcional)" htmlFor="r-notes" error={errors.notes?.[0]}>
            <Textarea rows={3} value={draft.notes} onChange={(e) => dispatch({ type: "setField", field: "notes", value: e.target.value })} maxLength={2000} />
          </Field>
          <div>
            <Segmented<RoutineVisibility>
              label="Visibilidad"
              value={visibility}
              onChange={setVisibility}
              options={[
                { id: "private", label: "Privada" },
                { id: "public", label: "Pública" },
              ]}
            />
            <p className="mt-2 text-ui-xs text-on-tone">
              {visibility === "public" ? "Aparece en tu perfil: cualquiera con cuenta la puede ver y copiar." : "Solo la ves vos."}
            </p>
          </div>
        </div>
      </Card>

      <section aria-label="Ejercicios" className="mt-3 grid grid-cols-1 gap-3">
        <h2 className="sr-only">Ejercicios</h2>
        {draft.exercises.map((e, i) => (
          <Fragment key={e.key}>
            <RoutineExerciseCard
              exercise={e}
              supersetRest={cardSuperset(draft.exercises, i)?.shown}
              isNew={isPendingExerciseId(e.exercise.id)}
              dispatch={dispatch}
              onSheet={setSheet}
              undoable={undoable}
              sort={sortOf(e.key)}
            />
            <SupersetLink exercises={draft.exercises} index={i} canJoin dispatch={dispatch} undoable={undoable} />
          </Fragment>
        ))}
        <Button ref={addRef} variant="secondary" size="lg" fullWidth icon="plus" onClick={() => setPicker({ replace: null })}>
          Agregar ejercicios
        </Button>
      </section>

      <BottomSlot slot="save">
        <>
          {failure ? (
            <InlineNotice
              kind="danger"
              action={
                failure.retry ? (
                  <Button size="sm" variant="secondary" pending={saving} onClick={save}>
                    Reintentar
                  </Button>
                ) : undefined
              }
            >
              {failure.text}
            </InlineNotice>
          ) : null}
          {missing ? <p className="text-center text-ui-xs text-fg-muted">Para guardar falta {missing}.</p> : null}
          <Button size="lg" fullWidth pending={saving || done} onClick={save}>
            {routine ? "Guardar cambios" : "Guardar rutina"}
          </Button>
        </>
      </BottomSlot>

      <Sheet
        open={asking}
        onClose={() => setAsking(false)}
        title={`¿Guardás los cambios de ${draft.routineName.trim() || "la rutina"}?`}
      >
        <div className="grid grid-cols-1 gap-2">
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              // Se cierra antes: si falta algo o falla, el motivo se ve en la barra. Sin `closeSheetThen`, que también suelta la pregunta.
              setAsking(false);
              save();
            }}
          >
            Guardar y salir
          </Button>
          <Button variant="secondary" size="lg" fullWidth onClick={() => setAsking(false)}>
            Seguir editando
          </Button>
          <Button variant="plain" fullWidth className="mt-4 text-danger" disabled={saving || done} onClick={leaveWithoutSaving}>
            {onBackStep ? "Volver sin guardar" : "Salir sin guardar"}
          </Button>
        </div>
      </Sheet>
      <EditorSheets draft={draft} sheet={sheet} onSheet={setSheet} onReplace={(key) => setPicker({ replace: key })} onSort={draft.exercises.length > 1 ? (key) => sortOf(key)?.open() : undefined} dispatch={dispatch} undoable={undoable} />
      {sortDialog}
      <ExercisePicker
        open={picker !== null}
        multiple={!replacing}
        title={replacing ? "Cambiar ejercicio" : undefined}
        detail={replacing ? `En lugar de ${replacing.exercise.name}` : undefined}
        inUse={draft.exercises.map((e) => e.exercise.id)}
        onClose={() => setPicker(null)}
        onConfirm={(exercises) => {
          if (replacing && exercises[0].id === replacing.exercise.id) return;
          if (replacing) dispatch({ type: "replaceExercise", key: replacing.key, exercise: exercises[0] });
          else dispatch({ type: "addExercises", exercises });
          toast.success(pickedToast(exercises.map((e) => e.name), replacing?.exercise.name));
        }}
      />
    </>
  );
}
