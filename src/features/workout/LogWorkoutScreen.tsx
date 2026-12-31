"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, Field, InlineNotice, PageHeader, Sheet, Textarea, toast } from "@/src/components/ui";
import { ExercisePicker, type ExerciseSummary } from "@/src/features/exercises";
import { PendingPhotoPicker, PhotoGrid, MAX_ACTIVITY_PHOTOS, type GridPhoto } from "@/src/features/media";
import { useLiveRoutine } from "@/src/features/routines/live-now";
import { useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { PRIVATE_NOTE_MAX, PUBLIC_NOTE_MAX, type ActivityInput } from "@/src/schemas/workout";
import { OTHER_CATEGORY_SLUG } from "@/src/server/activities/category-label";
import { deleteActivityMediaAction } from "@/src/server/actions/media";
import { getRoutineForEditorAction } from "@/src/server/actions/routines";
import { CategoryPicker } from "./CategoryPicker";
import { usePreviousSets } from "./live/usePreviousSets";
import { LoadExercisesSheet } from "./log/LoadExercisesSheet";
import { clip, PRIVATE_PLACEHOLDER, PUBLIC_PLACEHOLDER } from "./notes/notes-view";
import { offersRoutineChanges } from "./routine-changes";
import { LogExercise } from "./log/LogExercise";
import { WhenFields } from "./log/WhenFields";
import { useSort } from "./sort";
import { WorkoutDraftError, defaultStart, draftFromActivity, isEmptySet, newDraft, toActivityInput, workoutReducer, type WorkoutAction, type WorkoutDraft } from "./state";
import { SubmitWorkoutScreen } from "./SubmitWorkoutScreen";
import { joinedToNext } from "./superset";
import { SupersetTag } from "./SupersetTag";
import type { CategoryOption, RoutineOption } from "./types";
import { undoRemoval } from "./undo";
import { draftKey, isDraftDirty, logDraftId, useDraftPersistence } from "./useDraftPersistence";

type EditInitial = { input: ActivityInput & { id: string }; exercises: ExerciseSummary[]; photos: GridPhoto[] };

/**
 * Registrar algo ya hecho, o editarlo: qué, los ejercicios (opcional), cuándo y cuánto, fotos y notas, con el botón de
 * guardar abajo. Al registrar, lo cargado queda en el teléfono hasta guardar; al editar no hay borrador.
 */
export function LogWorkoutScreen({
  kind,
  categories,
  routines,
  tz,
  nowMs,
  edit,
  initialRoutine,
  initialCategoryId,
}: {
  kind: "create" | "edit";
  categories: CategoryOption[];
  routines: RoutineOption[];
  tz: string;
  /** "Ahora" del servidor (la hora por defecto es ahora − duración). */
  nowMs: number;
  edit?: EditInitial;
  /** `/workout/new?routine=<id>` */
  initialRoutine?: RoutineForEditor | null;
  /** `/workout/new?category=<id>` */
  initialCategoryId?: string | null;
}) {
  const [draft, dispatch] = useReducer(workoutReducer, undefined, (): WorkoutDraft => {
    if (edit) return draftFromActivity(edit.input, new Map(edit.exercises.map((e) => [e.id, e])));
    const d = { ...newDraft("log", defaultStart(nowMs, null, tz)), activityCategoryId: initialCategoryId ?? null };
    if (!initialRoutine) return d;
    return {
      ...workoutReducer(d, { type: "loadRoutine", routine: initialRoutine }),
      activityCategoryId: initialCategoryId ?? categories.find((c) => c.usesExercises)?.id ?? null,
    };
  });
  const { sortOf, dialog: sortDialog } = useSort(draft.exercises, dispatch);
  /** Cómo empezó la pantalla: mientras no se toque nada, no hay nada que guardar. */
  const [initialDraft] = useState(draft);
  const today = defaultStart(nowMs, null, tz).localDate;

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const dropError = (key: string) => setErrors((e) => (key in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)) : e));
  const [timeTouched, setTimeTouched] = useState(kind === "edit");
  const [dateTouched, setDateTouched] = useState(kind === "edit");
  const [photos, setPhotos] = useState<File[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<GridPhoto[]>(edit?.photos ?? []);
  const [submitting, setSubmitting] = useState<ActivityInput | null>(null);
  const [saved, setSaved] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [sheet, setSheet] = useState<"load" | "pick" | null>(null);
  // Al cambiar una hoja por otra, el `close` de la que se fue llega tarde: no tiene que cerrar la nueva.
  const closeSheet = (which: "load" | "pick") => setSheet((s) => (s === which ? null : s));

  // Borrador en el teléfono, solo al registrar. Uno por cada rutina con la que se entra: no pisa el de siempre.
  const storageKey = draftKey("log", kind === "edit" && edit ? edit.input.id : logDraftId(initialRoutine?.id ?? null));
  const persistable = kind === "create";
  const { saved: stored, clear } = useDraftPersistence(storageKey, draft, persistable && !saved && draft !== initialDraft);
  const restored = useRef(false);
  useEffect(() => {
    if (!persistable || restored.current || stored === undefined) return;
    restored.current = true;
    if (!stored || !isDraftDirty(stored.draft) || stored.draft.mode !== "log") return;
    // Si se llegó eligiendo una actividad, esa es la que vale.
    dispatch({ type: "replace", draft: initialCategoryId ? { ...stored.draft, activityCategoryId: initialCategoryId } : stored.draft });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restaura una sola vez el borrador de localStorage, leído después de montar
    setTimeTouched(true);
    setDateTouched(true);
    setRecovered(true);
  }, [stored, persistable, initialCategoryId]);

  const discardRecovered = () => {
    const before = draft;
    clear();
    setRecovered(false);
    dispatch({ type: "replace", draft: initialDraft });
    setTimeTouched(false);
    setDateTouched(false);
    toast("Descartaste lo que habías cargado.", {
      duration: 8000,
      action: {
        label: "Deshacer",
        onClick: () => {
          dispatch({ type: "replace", draft: before });
          setTimeTouched(true);
          setDateTouched(true);
        },
      },
    });
  };

  const category = categories.find((c) => c.id === draft.activityCategoryId) ?? null;
  const isOther = category?.slug === OTHER_CATEGORY_SLUG;
  const exerciseIds = useMemo(() => draft.exercises.map((e) => e.exercise.id), [draft.exercises]);
  const previous = usePreviousSets(exerciseIds, edit?.input.id);
  const sent = draft.exercises.filter((e) => e.sets.some((s) => !isEmptySet(s)));

  const setDuration = (v: number | null) => {
    dispatch({ type: "setField", field: "durationMinutes", value: v });
    dropError("durationMinutes");
    // Otro día no se sabe a qué hora terminó: se deja la hora que estaba.
    if (timeTouched || (dateTouched && draft.localDate !== today)) return;
    const start = defaultStart(Date.now(), v, tz);
    dispatch({ type: "setField", field: "localTime", value: start.localTime });
    if (!dateTouched) dispatch({ type: "setField", field: "localDate", value: start.localDate });
  };

  const undoable = (action: WorkoutAction, message: string) => {
    const undo = undoRemoval(draft, action);
    dispatch(action);
    toast(message, { duration: 8000, action: undo ? { label: "Deshacer", onClick: () => dispatch(undo) } : undefined });
  };

  // Al cargar los primeros ejercicios, el botón que abrió la hoja ya no está: el foco va a lo cargado.
  const list = useRef<HTMLElement>(null);
  const focusList = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) list.current?.focus({ preventScroll: true });
    }, 100);

  const pickRoutine = async (id: string) => {
    const r = await getRoutineForEditorAction(id).catch(() => null);
    if (!r?.ok) {
      toast.error(r?.error ?? "No pudimos cargar la rutina. Revisá tu conexión.");
      return;
    }
    dispatch({ type: "appendRoutine", routine: r.data });
    closeSheet("load");
    focusList();
    toast.success(`Cargaste ${r.data.name}. Cambiá lo que haya sido distinto.`);
  };

  const onSave = () => {
    try {
      const input = toActivityInput(draft, { needsName: isOther });
      setErrors({});
      setSubmitting(input);
    } catch (e) {
      if (!(e instanceof WorkoutDraftError)) throw e;
      setErrors(e.fieldErrors);
      if (e.fieldErrors.customCategoryName) document.getElementById("custom-category")?.focus();
      toast.error(e.message);
    }
  };

  const onSaved = useCallback(() => {
    setSaved(true);
    clear();
  }, [clear]);

  const removeExistingPhoto = async (id: string) => {
    const r = await deleteActivityMediaAction(id);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    setExistingPhotos((l) => l.filter((p) => p.id !== id));
    toast.success("Borraste la foto.");
    return true;
  };

  // Editar no guarda borrador: salir con cambios pregunta. Al registrar no, porque queda en el teléfono.
  const leaveTo = useLeaveTo();
  const [asking, setAsking] = useState(false);
  useLeaveGuard(kind === "edit" && !saved && (draft !== initialDraft || photos.length > 0), () => setAsking(true));

  /** Con uno en curso no se ofrece empezar otro: el aviso de abajo ya lo dice. */
  const liveNow = useLiveRoutine();
  const openLoad = () => setSheet(kind === "edit" ? "pick" : "load");
  const categoryError = errors.activityCategoryId?.[0];

  return (
    <div>
      <PageHeader title={kind === "edit" ? "Editar entrenamiento" : "Registrar entrenamiento"} parent={edit ? `/workout/${edit.input.id}` : "/home"} />
      <div className="grid grid-cols-1 gap-3">
        {kind === "edit" ? null : recovered ? (
          <InlineNotice
            action={
              <Button variant="plain" size="sm" className="text-danger" onClick={discardRecovered}>
                Descartar
              </Button>
            }
          >
            Recuperamos lo que no guardaste.
          </InlineNotice>
        ) : liveNow ? null : (
          <Link href="/routines" className="flex min-h-11 flex-wrap items-center gap-x-1.5 px-1 text-ui-sm">
            <span className="text-fg-muted">¿Vas a entrenar ahora?</span> <span className="font-bold text-primary">Empezá una rutina ›</span>
          </Link>
        )}

        <Card as="section" tone="green" title="¿Qué hiciste?">
          <div className="mt-3.5">
            <CategoryPicker
              categories={categories}
              value={draft.activityCategoryId}
              invalid={!!categoryError}
              onChange={(id) => {
                dispatch({ type: "setField", field: "activityCategoryId", value: id });
                dropError("activityCategoryId");
              }}
              // Un borrador guardado antes de que existiera el campo no lo trae.
              customName={draft.customCategoryName ?? ""}
              onCustomNameChange={(value) => {
                dispatch({ type: "setField", field: "customCategoryName", value });
                dropError("customCategoryName");
              }}
              customNameError={errors.customCategoryName?.[0]}
            />
          </div>
          {categoryError && (
            <p role="alert" className="mt-2 text-ui-xs font-semibold text-danger-text">
              {categoryError}
            </p>
          )}
          {category?.usesExercises && draft.exercises.length === 0 && (
            <Button variant="secondary" fullWidth icon="plus" className="mt-3.5" onClick={openLoad}>
              Cargar ejercicios (opcional)
            </Button>
          )}
        </Card>

        {draft.exercises.length > 0 && (
          <section ref={list} tabIndex={-1} aria-label="Ejercicios" className="grid grid-cols-1 gap-2.5 outline-none">
            {errors.exercises && (
              <p role="alert" className="text-ui-xs font-semibold text-danger-text">
                {errors.exercises[0]}
              </p>
            )}
            {draft.exercises.map((ex, i) => (
              <Fragment key={ex.key}>
                <LogExercise
                  exercise={ex}
                  errorIndex={sent.indexOf(ex)}
                  errors={errors}
                  previous={previous[ex.exercise.id]}
                  dispatch={dispatch}
                  undoable={undoable}
                  sort={sortOf(ex.key)}
                />
                {joinedToNext(draft.exercises, i) ? <SupersetTag /> : null}
              </Fragment>
            ))}
            <Button variant="secondary" fullWidth icon="plus" onClick={openLoad}>
              Cargar más ejercicios
            </Button>
          </section>
        )}

        <Card as="section" title="¿Cuándo y cuánto?">
          <WhenFields
            localDate={draft.localDate}
            localTime={draft.localTime}
            durationMinutes={draft.durationMinutes}
            timeTouched={timeTouched}
            today={today}
            errors={errors}
            onDate={(value) => {
              setDateTouched(true);
              dispatch({ type: "setField", field: "localDate", value });
              dropError("localDate");
            }}
            onTime={(value) => {
              setTimeTouched(true);
              dispatch({ type: "setField", field: "localTime", value });
              dropError("localTime");
            }}
            onDuration={setDuration}
          />
        </Card>

        <Card as="section" title="Fotos y notas">
          <div className="mt-3 grid grid-cols-1 gap-3.5">
            {existingPhotos.length > 0 && <PhotoGrid photos={existingPhotos} onDelete={removeExistingPhoto} />}
            <PendingPhotoPicker value={photos} onChange={setPhotos} max={Math.max(0, MAX_ACTIVITY_PHOTOS - existingPhotos.length)} />
            <Field label="Para tus amigos" htmlFor="w-public-note" hint="La ven con el entrenamiento quienes te siguen y la gente de tus grupos.">
              <Textarea
                id="w-public-note"
                value={draft.publicNote}
                onChange={(e) => dispatch({ type: "setField", field: "publicNote", value: clip(e.target.value, PUBLIC_NOTE_MAX) })}
                placeholder={PUBLIC_PLACEHOLDER}
                maxLength={PUBLIC_NOTE_MAX}
              />
            </Field>
            <Field label="Solo para vos" htmlFor="w-notes" hint="No la ve nadie más.">
              <Textarea
                id="w-notes"
                value={draft.notes}
                onChange={(e) => dispatch({ type: "setField", field: "notes", value: e.target.value })}
                placeholder={PRIVATE_PLACEHOLDER}
                maxLength={PRIVATE_NOTE_MAX}
              />
            </Field>
          </div>
        </Card>
      </div>

      <BottomSlot slot="save">
        <Button size="lg" fullWidth onClick={onSave}>
          {kind === "edit" ? "Guardar cambios" : "Guardar entrenamiento"}
        </Button>
      </BottomSlot>

      {sortDialog}
      {kind === "create" && (
        <LoadExercisesSheet open={sheet === "load"} onClose={() => closeSheet("load")} routines={routines} today={today} onPickRoutine={pickRoutine} onPickByHand={() => setSheet("pick")} />
      )}
      <ExercisePicker
        open={sheet === "pick"}
        multiple
        onClose={() => closeSheet("pick")}
        onConfirm={(exercises) => {
          dispatch({ type: "addExercises", exercises });
          focusList();
        }}
      />

      {edit && (
        <Sheet open={asking} onClose={() => setAsking(false)} title="¿Guardás los cambios del entrenamiento?">
          <div className="grid gap-2">
            <Button
              size="lg"
              fullWidth
              onClick={() => {
                // Se cierra antes: si falta algo, el error tiene que verse. Sin `closeSheetThen`, que también suelta la pregunta.
                setAsking(false);
                onSave();
              }}
            >
              Guardar y salir
            </Button>
            <Button variant="secondary" size="lg" fullWidth onClick={() => setAsking(false)}>
              Seguir editando
            </Button>
            <Button variant="plain" fullWidth className="mt-4 text-danger" onClick={() => leaveTo(`/workout/${edit.input.id}`)}>
              Salir sin guardar
            </Button>
          </div>
        </Sheet>
      )}

      <SubmitWorkoutScreen
        open={submitting !== null}
        kind={kind}
        activityId={edit?.input.id}
        input={submitting}
        photos={photos}
        title={draft.routineName || (isOther && draft.customCategoryName?.trim()) || category?.name || "Entrenamiento"}
        mixedRoutines={draft.routineId !== null && !offersRoutineChanges(draft)}
        onBackToEdit={() => setSubmitting(null)}
        onSaved={onSaved}
      />
    </div>
  );
}
