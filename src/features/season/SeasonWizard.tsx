"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, cn, ConfirmDanger, InlineNotice, PageHeader, Sheet, toast } from "@/src/components/ui";
import { useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
import { createSeasonAction, updateSeasonAction } from "@/src/server/actions/seasons";
import { DeleteSeasonDialog } from "./season-dialogs";
import { initialSeasonForm, mapFieldErrors, seasonFormFromSummary, validateSeasonForm, type CategoryOption, type FormErrors, type SeasonFormState } from "./season-form-state";
import type { EditableSeason } from "./types";
import { EDIT_NOTES, endEarlierText, errorsOfStep, firstStepWithError, STEPS } from "./wizard-steps";
import { StepActivities } from "./wizard/StepActivities";
import { StepAwards } from "./wizard/StepAwards";
import { StepBasics } from "./wizard/StepBasics";
import { StepGoal } from "./wizard/StepGoal";
import { StepRules } from "./wizard/StepRules";

type Props = {
  group: { id: string; name: string; isOwner: boolean };
  categories: CategoryOption[];
  today: string;
  /** Las demás del grupo, para avisar que las fechas se pisan sin ir al servidor. */
  otherSeasons: { name: string; startDate: string; endDate: string }[];
  /** Si está, edita esa temporada. */
  season?: EditableSeason;
};

/** Crear o editar una temporada en cinco pasos. Al editar se puede saltar a cualquiera y guardar desde donde estés. */
export function SeasonWizard({ group, categories, today, otherSeasons, season }: Props) {
  const leaveTo = useLeaveTo();
  const [state, setState] = useState<SeasonFormState>(() => (season ? seasonFormFromSummary(season, categories) : initialSeasonForm(categories, today)));
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<FormErrors>({});
  /** Qué se intentó: desde ahí los errores se recalculan en vivo, los del paso o todos. */
  const [tried, setTried] = useState<"step" | "all" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [sheet, setSheet] = useState<"leave" | "delete" | "earlier" | null>(null);
  const [pending, start] = useTransition();
  /** Guardado: el botón no vuelve mientras se sale, para que un segundo toque no cree otra. */
  const [saved, setSaved] = useState(false);
  const saving = pending || saved;
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const groupHref = `/group/${group.id}`;
  const last = step === STEPS.length;

  const errorsNow = (s: SeasonFormState): FormErrors => {
    const v = validateSeasonForm(s, group.id, otherSeasons);
    return v.ok ? {} : v.errors;
  };

  function update(next: SeasonFormState) {
    setState(next);
    setDirty(true);
    if (tried) setErrors(tried === "all" ? errorsNow(next) : errorsOfStep(errorsNow(next), step));
  }

  // El foco se mueve después de pintar: al título si cambió el paso, al campo si hay un error.
  const [focus, setFocus] = useState<{ on: "title" | "error" } | null>(null);
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => {
      if (focus.on === "title") {
        window.scrollTo({ top: 0 });
        heading.current?.focus({ preventScroll: true });
        return;
      }
      const field = body.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? body.current?.querySelector<HTMLElement>('[role="alert"]');
      field?.closest("details")?.setAttribute("open", "");
      field?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [focus]);

  function goTo(n: number) {
    setStep(n);
    if (tried !== "all") {
      setTried(null);
      setErrors({});
    }
    setFocus({ on: "title" });
  }

  function next() {
    const all = errorsNow(state);
    const mine = errorsOfStep(all, step);
    if (!Object.keys(mine).length) {
      goTo(step + 1);
      return;
    }
    setErrors(tried === "all" ? all : mine);
    setTried(tried ?? "step");
    setFocus({ on: "error" });
  }

  // Sin empezar la borra cualquier admin; después, solo el dueño.
  const canDelete = !!season && (season.status === "upcoming" || group.isOwner);
  const earlier = season ? endEarlierText(season, state.endDate, today) : null;

  function showErrors(e: FormErrors) {
    setSheet(null);
    setErrors(e);
    const first = firstStepWithError(e);
    if (!first) return;
    setStep(first);
    setFocus({ on: "error" });
  }

  /** `sure`: ya dijo que sí a cerrarla antes. */
  function save(sure = false) {
    setTried("all");
    const v = validateSeasonForm(state, group.id, otherSeasons);
    if (!v.ok) {
      showErrors(v.errors);
      toast.error("Revisá los campos marcados.");
      return;
    }
    if (earlier && !sure) {
      setSheet("earlier");
      return;
    }
    start(async () => {
      // Sin red la acción rechaza: sin esto se cae la pantalla con todo lo cargado.
      const r = await (season ? updateSeasonAction(season.id, v.input) : createSeasonAction(v.input)).catch(() => null);
      if (!r) {
        toast.error("No pudimos guardar la temporada. Probá de nuevo.");
        return;
      }
      if (r.ok) {
        setSheet(null);
        setSaved(true);
        toast.success(r.message ?? "Listo");
        leaveTo(groupHref);
        return;
      }
      const mapped = r.fieldErrors ? mapFieldErrors(r.fieldErrors, state) : {};
      // Una regla sin campo (fechas que se pisan) va a las fechas.
      if (!Object.keys(mapped).length && /fecha|superpon/i.test(r.error)) mapped.startDate = r.error;
      showErrors(mapped);
      toast.error(r.error);
    });
  }

  /** Atrás: el paso anterior; en el primero, pregunta. En el primero sin cambios no pasa por acá y sale. */
  useLeaveGuard(
    step > 1 || dirty,
    () => {
      if (step > 1) goTo(step - 1);
      else setSheet("leave");
    },
    { unload: dirty }
  );

  const props = { state, errors, onChange: update, season };
  const note = season && step === 1 ? EDIT_NOTES[season.status] : undefined;
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title={season ? "Editar temporada" : "Nueva temporada"} parent={groupHref} />

      {season ? (
        <nav aria-label="Pasos" className="flex gap-[8px]">
          {STEPS.map((name, i) => (
            <button key={name} type="button" aria-label={`Ir a ${name}`} aria-current={i + 1 === step ? "step" : undefined} onClick={() => goTo(i + 1)} className="flex min-h-11 min-w-[44px] flex-1 items-center">
              <Bar done={i < step} />
            </button>
          ))}
        </nav>
      ) : (
        <div aria-hidden className="flex gap-1">
          {STEPS.map((name, i) => (
            <Bar key={name} done={i < step} />
          ))}
        </div>
      )}
      <p className={cn("mb-3 text-ui-xs break-words text-fg-muted", !season && "mt-1.5")}>
        Paso {step} de {STEPS.length} · {group.name}
      </p>

      {note ? <InlineNotice className="mb-3">{note}</InlineNotice> : null}

      <div ref={body}>
        <Card as="section" tone="blue" className="grid grid-cols-1 gap-4">
          <h2 ref={heading} tabIndex={-1} className="font-title text-ui-md outline-none">
            {STEPS[step - 1]}
          </h2>
          {step === 1 ? <StepBasics {...props} /> : null}
          {step === 2 ? <StepGoal {...props} /> : null}
          {step === 3 ? <StepActivities {...props} categories={categories} /> : null}
          {step === 4 ? <StepAwards {...props} /> : null}
          {step === 5 ? <StepRules {...props} /> : null}
        </Card>
      </div>

      {canDelete && step === 1 ? (
        <Button variant="plain" fullWidth className="mt-3 text-danger" onClick={() => setSheet("delete")}>
          Borrar la temporada
        </Button>
      ) : null}

      <BottomSlot slot="save">
        <div className="flex flex-wrap gap-2.5">
          {season && !last ? (
            <Button variant="secondary" size="lg" className="flex-1" pending={saving} onClick={() => save()}>
              Guardar
            </Button>
          ) : null}
          <Button size="lg" className="flex-1" pending={last && saving} disabled={saving} onClick={() => (last ? save() : next())}>
            {last ? (season ? "Guardar cambios" : "Crear temporada") : "Siguiente"}
          </Button>
        </div>
      </BottomSlot>

      <Sheet open={sheet === "leave"} onClose={() => setSheet(null)} title={season ? "¿Guardás los cambios?" : "¿Salís sin crearla?"}>
        <div className="grid grid-cols-1 gap-2">
          <Button size="lg" fullWidth onClick={() => setSheet(null)}>
            Seguir editando
          </Button>
          {season ? (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                // Sin `closeSheetThen`, que también suelta la pregunta: si no se guarda, atrás tiene que volver a preguntar.
                setSheet(null);
                save();
              }}
            >
              Guardar y salir
            </Button>
          ) : null}
          <Button variant="plain" fullWidth className="mt-4 text-danger" onClick={() => leaveTo(groupHref)}>
            {season ? "Salir sin guardar" : "Salir y perder lo cargado"}
          </Button>
        </div>
      </Sheet>
      <ConfirmDanger
        open={sheet === "earlier"}
        onClose={() => setSheet(null)}
        title="¿Cerrar la temporada antes?"
        description={earlier}
        confirmLabel="Cerrar antes"
        safeLabel="Seguir compitiendo"
        pending={saving}
        onConfirm={() => save(true)}
      />
      {season && canDelete ? <DeleteSeasonDialog open={sheet === "delete"} onClose={() => setSheet(null)} seasonId={season.id} onDeleted={() => leaveTo(groupHref)} /> : null}
    </div>
  );
}

const Bar = ({ done }: { done: boolean }) => <span className={cn("block h-2 flex-1 rounded-full", done ? "bg-primary" : "bg-fg/35")} />;
