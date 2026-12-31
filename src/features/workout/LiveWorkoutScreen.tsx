"use client";
import { Fragment, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmDanger, EmptyState, cn, toast } from "@/src/components/ui";
import { ExercisePicker, type ExerciseSummary } from "@/src/features/exercises";
import { useBack, useLeaveTo } from "@/src/lib/nav/back";
import type { RoutineForEditor } from "@/src/schemas/routine";
import type { ActivityInput } from "@/src/schemas/workout";
import { OTHER_CATEGORY_SLUG } from "@/src/server/activities/category-label";
import { finishedInput } from "./finish-live";
import { FinishSheet } from "./live/FinishSheet";
import { ForgottenWorkout } from "./live/ForgottenWorkout";
import { LiveExercise } from "./live/LiveExercise";
import { LiveHeader } from "./live/LiveHeader";
import { PausedFoot } from "./live/PausedFoot";
import { RestBar, useRestTimer } from "./live/RestBar";
import { UpNext } from "./live/UpNext";
import { RestPermission } from "./live/RestPermission";
import { usePreviousSets } from "./live/usePreviousSets";
import { discardTitle, discardedText, liveTitle } from "./live-copy";
import { notifyLive, takeFinishRequest } from "./live-controls";
import { liveHref } from "./live-draft";
import { endMsFor, freshStart, isResumable, liveStatus, durationFor, minutesUntil, needsEndConfirmation, pausedMinutesUntil, type EndChoice, type LiveStatus } from "./live-session";
import { isPaused, pausesOf } from "./pause";
import { dropRest, primeRestAudio, restTimerKey } from "./rest-alerts";
import { freezeRest, restLeft, thawRest } from "./rest-timer";
import { useSort } from "./sort";
import { completeSet, type CompletionResult } from "./set-completion";
import { WorkoutDraftError, defaultStart, draftFromRoutine, draftSummary, newDraft, workoutReducer, type ExerciseDraft, type WorkoutAction, type WorkoutDraft } from "./state";
import { blocksOf, cardSuperset, isRoundRest, membersAt, nextToDo, restAfter, startedRest } from "./superset";
import { SupersetLink } from "./SupersetLink";
import { SubmitWorkoutScreen } from "./SubmitWorkoutScreen";
import type { CategoryOption, NotesLog } from "./types";
import { undoRemoval } from "./undo";
import { useDraftOwner } from "./draft-owner";
import { draftKey, readDraft, useDraftPersistence, writeDraft } from "./useDraftPersistence";

function freshDraft(routine: RoutineForEditor | null, tz: string): WorkoutDraft {
  const nowMs = Date.now();
  const start = { ...defaultStart(nowMs, null, tz), nowMs };
  return routine ? draftFromRoutine(routine, "live", start) : newDraft("live", start);
}

/** `freshStart`, con el día y la hora que le tocan. */
function startNow(draft: WorkoutDraft, nowMs: number, tz: string): WorkoutDraft {
  const fresh = freshStart(draft, nowMs);
  return fresh === draft ? draft : { ...fresh, ...defaultStart(nowMs, null, tz) };
}

/** Mantiene la pantalla prendida mientras se entrena (Wake Lock API, si existe). */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const request = async () => {
      try {
        const l = (await navigator.wakeLock?.request("screen")) ?? null;
        if (active) lock = l;
        else void l?.release();
      } catch {
        // sin permiso / sin soporte: la pantalla se apaga como siempre
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

/** Bloquea el scroll del documento mientras el overlay está montado. */
function useScrollLock() {
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, []);
}

const doneOf = (e: ExerciseDraft) => `${e.sets.filter((s) => s.completed).length} de ${e.sets.length}`;
const allDone = (e: ExerciseDraft) => e.sets.length > 0 && e.sets.every((s) => s.completed);
/** Los que entran plegados: ya hechos. Una superserie se pliega entera, cuando no le falta nada. */
const doneKeys = (list: ExerciseDraft[]) =>
  blocksOf(list)
    .map(({ start, end }) => list.slice(start, end))
    .filter((b) => b.every(allDone))
    .flatMap((b) => b.map((e) => e.key));
/** Cuántos ejercicios anteriores al que toca quedan a la vista al entrar. */
const SHOWN_BEFORE = 2;

/** Lo que está abierto encima de la lista. */
type Layer = "forgotten" | "finish" | "discard" | null;

/**
 * Entrenamiento en vivo (`/routines/[id]/live`, o `/workout/live` en blanco): pantalla completa, con el cronómetro arriba, las series para tildar y
 * el descanso abajo. El borrador vive en localStorage: al volver sigue donde estaba (el cronómetro cuenta desde la hora
 * real de inicio). Si parece olvidado (más de 1 h sin tildar) pregunta cuándo terminó.
 */
export function LiveWorkoutScreen({
  liveId,
  routine,
  categories,
  notesLog,
  tz,
}: {
  /** El final de la clave del borrador: el id de la rutina, o `BLANK_LIVE_ID`. */
  liveId: string;
  /** `null`: entrenamiento en blanco. */
  routine: RoutineForEditor | null;
  categories: CategoryOption[];
  notesLog?: NotesLog;
  tz: string;
}) {
  const router = useRouter();
  const name = routine?.name ?? null;
  const title = liveTitle(name);
  // De dónde se viene casi siempre: las rutinas, o Inicio si se arrancó en blanco desde "Entrenar".
  const back = routine ? "/routines" : "/home";
  const exit = useBack(back);
  const leaveTo = useLeaveTo();
  const owner = useDraftOwner();
  const key = draftKey("live", liveId);
  const [draft, dispatch] = useReducer(workoutReducer, undefined, () => freshDraft(routine, tz));
  const { sortOf, dialog: sortDialog } = useSort(draft.exercises, dispatch, doneOf);
  /** Ya se leyó lo guardado en el teléfono. Hasta entonces no se escribe nada, para no pisarlo. */
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [layer, setLayer] = useState<Layer>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [picker, setPicker] = useState<{ replace: string | null } | null>(null);
  const defaultCategory = categories.find((c) => c.slug === "strength") ?? categories.find((c) => c.usesExercises) ?? categories[0];
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategory?.id ?? null);
  const chosen = categories.find((c) => c.id === categoryId);
  /** Sin rutina, el resumen se titula con la actividad: "Fuerza", o lo que se escribió en "Otra". */
  const chosenActivity = (chosen?.slug === OTHER_CATEGORY_SLUG ? draft.customCategoryName?.trim() : "") || chosen?.name || "Entrenamiento";
  const [submitting, setSubmitting] = useState<ActivityInput | null>(null);
  /** Al terminar: cómo estaba el tiempo en ese momento, la hora de fin elegida y los minutos si se corrigieron. */
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [endChoice, setEndChoice] = useState<EndChoice>({ kind: "now" });
  const [minutes, setMinutes] = useState<number | null>(null);
  const [timer, setTimer] = useRestTimer(restTimerKey(key));
  const { clear, cancel } = useDraftPersistence(key, draft, ready && !saved);
  const list = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Al salir ya se escribió (o se borró) lo último, porque `useDraftPersistence` va antes: que el aviso no tarde un segundo en enterarse.
  useEffect(() => notifyLive, []);

  const finishAsked = useRef(false);

  useWakeLock();
  useScrollLock();

  // Entrar: si hay uno a medias se sigue directo, con lo ya hecho plegado.
  useEffect(() => {
    const stored = readDraft(key, owner);
    const nowMs = Date.now();
    const done = stored ? draftSummary(stored.draft).setsDone : 0;
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage no existe en el servidor: se lee al montar */
    if (stored && isResumable(stored.draft, nowMs, done)) {
      const resumed = startNow(stored.draft, nowMs, tz);
      dispatch({ type: "replace", draft: resumed });
      setCollapsed(new Set(doneKeys(resumed.exercises)));
      const st = liveStatus(resumed, nowMs);
      // En desarrollo el efecto corre dos veces: el pedido se consume en la primera y se recuerda.
      finishAsked.current = finishAsked.current || takeFinishRequest(liveId, nowMs);
      if (finishAsked.current) {
        // Vino de "Terminar" del aviso: la hoja de terminar, igual que tocando "Terminar" acá. No guarda nada sola.
        setStatus(st);
        setEndChoice(st.stale && st.lastSetAtMs !== null ? { kind: "suggested" } : { kind: "now" });
        setMinutes(null);
        setLayer("finish");
      } else if (st.stale && done > 0) {
        setStatus(st);
        setLayer("forgotten");
      }
    }
    setNow(nowMs);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [key, owner, liveId, tz]);

  // Se guardó o se descartó en otra pestaña: esta deja de escribir, para no revivirlo, y sale. Si acá ya se está guardando, sigue.
  // El aviso puede llegar tarde, con otro entrenamiento ya empezado en esa clave: por eso no se borra nada, y si el que está es
  // este mismo (se deshizo el descarte) no se cerró.
  const closedElsewhere = useEffectEvent(() => {
    if (saved || submitting || readDraft(key, owner)?.draft.clientRequestId === draft.clientRequestId) return;
    setSaved(true);
    cancel();
    dropRest(restTimerKey(key));
    leaveTo(back);
    toast("Ya lo cerraste en otra pestaña.");
  });

  // Otra pestaña pausó o reanudó desde el aviso: de lo guardado se toman solo las pausas. Lo demás es lo de esta pantalla.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      if (e.newValue === null) return closedElsewhere();
      const stored = readDraft(key, owner);
      if (stored) dispatch({ type: "syncPauses", pauses: pausesOf(stored.draft) });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, owner]);

  // Al cambiar una hoja por otra, el `close` de la que se fue llega tarde: no tiene que cerrar la nueva.
  const closeLayer = (which: Layer) => setLayer((l) => (l === which ? null : l));

  const summary = draftSummary(draft);
  const finished = summary.setsTotal > 0 && summary.setsDone === summary.setsTotal;
  const live = ready && now !== null && draft.startedAtMs !== null ? liveStatus(draft, now) : null;
  const elapsedS = live ? Math.floor(live.elapsedMs / 1000) : null;
  const paused = isPaused(draft);
  const pausedForS = live && live.pausedSinceMs !== null ? Math.max(0, Math.floor((live.nowMs - live.pausedSinceMs) / 1000)) : 0;

  const pause = () => {
    const nowMs = Date.now();
    dispatch({ type: "pause", nowMs });
    setNow(nowMs); // el reloj queda quieto en este instante, no en el segundo que viene
    // El descanso se frena con los segundos que quedaban: no suena y sigue al reanudar.
    if (timer) setTimer(freezeRest(timer, nowMs));
  };
  const resume = () => {
    const nowMs = Date.now();
    dispatch({ type: "resume", nowMs });
    setNow(nowMs);
    if (timer) {
      primeRestAudio();
      setTimer(thawRest(timer, nowMs));
    }
  };
  const next = nextToDo(draft.exercises);
  const nextSetKey = next?.set.key ?? null;
  const exerciseIds = useMemo(() => draft.exercises.map((e) => e.exercise.id), [draft.exercises]);
  const previous = usePreviousSets(exerciseIds);

  // Una vez, al entrar: baja hasta el ejercicio que toca, con un par de los anteriores a la vista.
  const scrolled = useRef(false);
  useEffect(() => {
    if (!ready || scrolled.current) return;
    scrolled.current = true;
    const current = draft.exercises.findIndex((e) => e === nextToDo(draft.exercises)?.exercise);
    if (current > SHOWN_BEFORE) list.current?.querySelectorAll("[data-exercise]")[current - SHOWN_BEFORE]?.scrollIntoView({ block: "start" });
  }, [ready, draft.exercises]);

  // En una superserie la que sigue está en otra tarjeta: después de tildar, la trae a la vista. Solo ahí, y solo si no se
  // ve: el resto del tiempo el scroll es de la persona, y tocar la pantalla lo frena.
  const tickedIn = useRef<string | null>(null);
  useEffect(() => {
    const from = tickedIn.current;
    tickedIn.current = null;
    const to = nextToDo(draft.exercises);
    if (!from || !to || to.exercise.key === from) return;
    const row = list.current?.querySelector("[data-next]");
    const box = scroller.current;
    if (!row || !box) return;
    const [r, b] = [row.getBoundingClientRect(), box.getBoundingClientRect()];
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }, [draft.exercises]);

  const onSetDone = (ex: ExerciseDraft, index: number): CompletionResult => {
    const set = ex.sets[index];
    const nowMs = Date.now();
    const toggle: WorkoutAction = { type: "toggleSetDone", exerciseKey: ex.key, setKey: set.key, nowMs };
    if (set.completed) {
      dispatch(toggle);
      // El descanso en curso puede ser de otra serie: se corta solo si lo empezó esta, o su ronda.
      if (timer && startedRest(draft.exercises, set.key, timer.id)) setTimer(null);
      return { ok: true, patch: {} };
    }
    const result = completeSet(ex, index, previous[ex.exercise.id]?.[index]);
    if (!result.ok) return result;
    // La pantalla quedó abierta desde que se armó la lista: la primera serie es el comienzo, igual que al volver a entrar.
    const started = startNow(draft, nowMs, tz);
    if (started !== draft) dispatch({ type: "replace", draft: started });
    if (Object.keys(result.patch).length > 0) dispatch({ type: "updateSet", exerciseKey: ex.key, setKey: set.key, patch: result.patch });
    dispatch(toggle);
    if (membersAt(draft.exercises, draft.exercises.indexOf(ex))) tickedIn.current = ex.key;
    // El reductor ya cerró la pausa en `nowMs`. El descanso nuevo reemplaza al que estaba frenado.
    if (paused) toast("Se reanudó el entrenamiento.");
    const rest = summary.setsDone + 1 === summary.setsTotal ? 0 : restAfter(draft.exercises, set.key);
    if (rest > 0) {
      // Dentro del toque: habilita el audio para que los pitidos del fin puedan sonar.
      primeRestAudio();
      setTimer({ id: nowMs, startMs: nowMs, totalS: rest });
    } else setTimer(null);
    return result;
  };

  const undoable = (action: WorkoutAction, message: string) => {
    const undo = undoRemoval(draft, action);
    dispatch(action);
    toast(message, { duration: 8000, action: undo ? { label: "Deshacer", onClick: () => dispatch(undo) } : undefined });
  };

  const onPick = (exercises: ExerciseSummary[]) => {
    if (!picker) return;
    if (picker.replace === null) dispatch({ type: "addExercises", exercises });
    else if (exercises[0]) dispatch({ type: "replaceExercise", key: picker.replace, exercise: exercises[0] });
  };

  const openFinish = () => {
    const st = liveStatus(draft, Date.now());
    setStatus(st);
    setEndChoice(st.stale && st.lastSetAtMs !== null ? { kind: "suggested" } : { kind: "now" });
    setMinutes(null);
    setLayer("finish");
  };
  const asksEnd = status !== null && summary.setsDone > 0 && needsEndConfirmation(status);
  // A mano ("Otra duración" o −1/+1) vale lo que la persona dice: ahí no se habla de la pausa.
  const typedMinutes = asksEnd ? (endChoice.kind === "custom" ? endChoice.minutes : null) : minutes;
  const pausedMinutes = status && typedMinutes === null ? pausedMinutesUntil(status, asksEnd ? endMsFor(endChoice, status, status.nowMs) : status.nowMs) : 0;

  const save = (choice: EndChoice | null) => {
    if (!categoryId) {
      toast.error("Elegí qué hiciste");
      return;
    }
    // Se cuenta hasta que tocó "Terminar", que es lo que dice la hoja: el rato que estuvo abierta no suma.
    const nowMs = status?.nowMs ?? Date.now();
    const endMs = choice && status ? endMsFor(choice, status, nowMs) : nowMs;
    // A mano: "Otra duración" o los botones −1 y +1. Si no, se cuenta hasta `endMs` sin las pausas.
    const typed = choice ? (choice.kind === "custom" && status ? durationFor(choice, status) : undefined) : (minutes ?? undefined);
    try {
      // El borrador queda entero: si falla el guardado y se cierra la app, no se pierde lo que faltaba tildar.
      const input = finishedInput(draft, { categoryId, needsName: chosen?.slug === OTHER_CATEGORY_SLUG, endMs, tz, minutes: typed });
      setLayer(null);
      setSubmitting(input);
    } catch (e) {
      if (e instanceof WorkoutDraftError) toast.error(e.message);
      else throw e;
    }
  };

  const discard = () => {
    const copy = draft;
    setSaved(true);
    clear();
    leaveTo(back);
    toast(discardedText(name), {
      duration: 10_000,
      action: {
        label: "Deshacer",
        onClick: () => {
          writeDraft(key, copy, owner);
          router.push(liveHref(liveId));
        },
      },
    });
  };

  const onSaved = () => {
    setSaved(true);
    // Que el descanso no suene sobre el festejo.
    setTimer(null);
    clear();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <LiveHeader
        name={title}
        done={summary.setsDone}
        total={summary.setsTotal}
        perExercise={draft.exercises.map((e) => ({ done: e.sets.filter((s) => s.completed).length, total: e.sets.length }))}
        elapsedS={elapsedS}
        allDone={finished}
        paused={paused}
        onPause={pause}
        onResume={resume}
        onExit={exit}
        onFinish={openFinish}
      />

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-screen-sm px-3 pb-6">
          <section ref={list} aria-label="Ejercicios" className={cn("grid grid-cols-1 gap-2.5", paused && "opacity-45")}>
            {ready &&
              draft.exercises.map((ex, i) => (
                <Fragment key={ex.key}>
                  <LiveExercise
                    exercise={ex}
                    superset={cardSuperset(draft.exercises, i)}
                    routineName={title}
                    today={draft.localDate}
                    previous={previous[ex.exercise.id]}
                    notesLog={(ex.routineExerciseId && notesLog?.[ex.routineExerciseId]) || []}
                    nextSetKey={nextSetKey}
                    collapsed={collapsed.has(ex.key)}
                    onExpand={() => setCollapsed((c) => new Set([...c].filter((k) => k !== ex.key)))}
                    dispatch={dispatch}
                    onSetDone={onSetDone}
                    onReplace={(k) => setPicker({ replace: k })}
                    undoable={undoable}
                    sort={sortOf(ex.key)}
                  />
                  <SupersetLink exercises={draft.exercises} index={i} folded={collapsed.has(ex.key) && collapsed.has(draft.exercises[i + 1]?.key)} dispatch={dispatch} undoable={undoable} />
                </Fragment>
              ))}
          </section>
          {ready && draft.exercises.length === 0 ? (
            <EmptyState pose="lift" as="h2" title="Empezá por un ejercicio" description="Sumá lo que vayas a hacer. Podés agregar más en cualquier momento." />
          ) : null}
          {ready && (
            <Button variant={draft.exercises.length === 0 ? "primary" : "secondary"} fullWidth icon="plus" className="mt-2.5" onClick={() => setPicker({ replace: null })}>
              Agregar ejercicio
            </Button>
          )}
        </div>
      </div>

      {/* Sin descanso ni nada que decir queda vacío y no ocupa lugar. */}
      <footer className="mx-auto grid w-full max-w-screen-sm shrink-0 grid-cols-1 gap-2.5 rounded-t-[26px] bg-surface-1 px-4 pt-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] empty:hidden">
        {paused && ready ? (
          <PausedFoot pausedForS={pausedForS} restLeftS={timer && now !== null ? restLeft(timer, now) : null} onResume={resume} />
        ) : (
          <>
            {timer && <RestPermission />}
            <RestBar
              timer={timer}
              onChange={setTimer}
              lastSet={ready && finished ? summary.setsDone : null}
              upNext={timer && next && isRoundRest(draft.exercises, timer.id) ? <UpNext exercise={next.exercise} set={next.set} previous={previous[next.exercise.exercise.id]} /> : null}
            />
          </>
        )}
      </footer>

      {sortDialog}

      <ExercisePicker
        open={picker !== null}
        multiple={picker?.replace === null}
        title={picker?.replace ? "Cambiar ejercicio" : undefined}
        onClose={() => setPicker(null)}
        onConfirm={onPick}
      />

      {status && (
        <ForgottenWorkout
          open={layer === "forgotten"}
          name={name}
          status={status}
          done={summary.setsDone}
          tz={tz}
          onFinish={() => save({ kind: "suggested" })}
          onPickTime={openFinish}
          onResume={() => closeLayer("forgotten")}
        />
      )}

      <FinishSheet
        open={layer === "finish"}
        onClose={() => closeLayer("finish")}
        name={name}
        done={summary.setsDone}
        total={summary.setsTotal}
        categories={categories}
        categoryId={categoryId}
        onCategory={setCategoryId}
        customName={draft.customCategoryName ?? ""}
        onCustomName={(value) => dispatch({ type: "setField", field: "customCategoryName", value })}
        minutes={minutes ?? (status ? minutesUntil(status, status.nowMs) : 1)}
        pausedMinutes={pausedMinutes}
        onMinutes={setMinutes}
        end={asksEnd ? { status, value: endChoice, onChange: setEndChoice } : null}
        tz={tz}
        onSave={() => save(asksEnd ? endChoice : null)}
        onDiscard={() => setLayer("discard")}
      />

      <ConfirmDanger
        open={layer === "discard"}
        title={discardTitle(name)}
        description={
          summary.setsDone === 0
            ? "No hiciste ninguna serie."
            : summary.setsDone === 1
              ? "Se borra la serie que hiciste."
              : `Se borran las ${summary.setsDone} series que hiciste.`
        }
        confirmLabel={summary.setsDone > 1 ? `Descartar ${summary.setsDone} series` : "Descartar"}
        safeLabel="Seguir entrenando"
        onConfirm={discard}
        onClose={() => closeLayer("discard")}
      />

      <SubmitWorkoutScreen
        open={submitting !== null}
        kind="create"
        input={submitting}
        photos={[]}
        title={name ?? chosenActivity}
        onBackToEdit={() => setSubmitting(null)}
        onSaved={onSaved}
      />
    </div>
  );
}
