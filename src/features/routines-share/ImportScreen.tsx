"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, Field, PageHeader, Textarea, toast } from "@/src/components/ui";
import { refreshCatalogIfLoaded, useExerciseCatalog } from "@/src/features/exercises/useExerciseCatalog";
import { RoutineEditorScreen } from "@/src/features/routines/RoutineEditorScreen";
import { useLeaveTo } from "@/src/lib/nav/back";
import { importRoutineFromFilesWithAiAction, importRoutineWithAiAction } from "@/src/server/actions/routine-import";
import { createRoutinesAction } from "@/src/server/actions/routines";
import { checkTotalSize } from "./attachments";
import { AttachFiles, type PreparedFile } from "./AttachFiles";
import { aiImportToDraft, type AiImportResult } from "./ai-draft";
import { looksLikeBravoFormat, parseRoutineText } from "./format";
import { importDraftToRoutine, matchImport, pendingExercises } from "./match";
import { buildMultiDraft, multiDraftToInputs, routinesUsing, type MultiImportDraft } from "./multi";
import { ImportReview } from "./ImportReview";
import { RoutinesFound } from "./RoutinesFound";
import { AI_IMPORT_TIMEOUT_MS, MAX_IMPORT_TEXT_CHARS } from "./import-limits";
import { readFailure } from "./read-failure";
import type { ImportDraft } from "./types";

const MAX_CHARS = MAX_IMPORT_TEXT_CHARS;
const AI_WAIT_S = Math.round(AI_IMPORT_TIMEOUT_MS / 1000);
const PRIVACY =
  "Para leerla, enviamos el texto o los archivos y los nombres de tus ejercicios a OpenAI. No se guardan: ni en El Bravo ni en tu perfil.";

/**
 * Importar: pegar texto o adjuntar archivos (3b) → revisar ejercicios (encontrados / nuevos) → editor.
 * Primero se intenta el formato El Bravo (sin IA); si no alcanza y hay IA (`aiEnabled`), se ofrece "Leer con IA".
 */
export function ImportScreen({ aiEnabled = false }: { aiEnabled?: boolean }) {
  const leaveTo = useLeaveTo();
  const { catalog, muscles, loading, error } = useExerciseCatalog();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<PreparedFile[]>([]);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [offerAi, setOfferAi] = useState(false);
  /** Por qué no se pudo leer. Queda a la vista hasta que cambia lo escrito o se vuelve a intentar. */
  const [failure, setFailure] = useState<{ reason: string; detail?: string } | null>(null);
  const [found, setFound] = useState<{ result: AiImportResult; selected: boolean[] } | null>(null);
  const [multi, setMulti] = useState<MultiImportDraft | null>(null);
  const [created, setCreated] = useState(false);
  const [preparing, setPreparing] = useState(false); // AttachFiles comprimiendo o leyendo archivos
  const [aiPending, startAi] = useTransition();
  const busy = aiPending || preparing;
  const [creating, startCreate] = useTransition();

  const aiCardRef = useRef<HTMLDivElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (failure) failureRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [failure]);

  // El catálogo en memoria se vuelve a pedir al salir: una server action antes de navegar cuelga la cola del router.
  const createdExercises = useRef(false);
  useEffect(
    () => () => {
      if (createdExercises.current) refreshCatalogIfLoaded();
    },
    []
  );

  /** Puede quedar fuera de la vista: la traemos y le damos foco, así se lee antes de enviar. */
  const revealAiCard = () =>
    requestAnimationFrame(() => {
      const el = aiCardRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    });

  const read = () => {
    setFailure(null);
    if (error) return setFailure({ reason: error });
    const parsed = parseRoutineText(text);
    if (!looksLikeBravoFormat(parsed)) {
      if (aiEnabled) {
        setOfferAi(true);
        revealAiCard();
        return;
      }
      return setFailure({ reason: "No pudimos leer la rutina. Pegala en el formato de El Bravo (ej.: «Press de banca — 4×8 @ 60 kg»)." });
    }
    setDraft(matchImport(parsed, catalog));
  };

  const showAiResult = (data: AiImportResult) => {
    setOfferAi(false);
    if (data.routines.length > 1) return void setFound({ result: data, selected: data.routines.map(() => true) });
    setDraft(aiImportToDraft(data.routines[0], catalog));
  };

  const readWithAi = () =>
    startAi(async () => {
      setFailure(null);
      if (error) return setFailure({ reason: error });
      try {
        const r = await importRoutineWithAiAction(text);
        if (!r.ok) return setFailure({ reason: r.error }); // el texto queda en el campo para reintentar
        showAiResult(r.data);
      } catch (e) {
        setFailure(readFailure("text", e, navigator.onLine));
      }
    });

  const readFilesWithAi = () =>
    startAi(async () => {
      setFailure(null);
      if (error) return setFailure({ reason: error });
      const tooBig = checkTotalSize(files.map((f) => f.blob.size));
      if (tooBig) return setFailure({ reason: tooBig }); // sin llamar a la acción: no gasta cuota
      const form = new FormData();
      for (const f of files) form.append("files", f.blob, f.uploadName);
      try {
        const r = await importRoutineFromFilesWithAiAction(form);
        if (!r.ok) return setFailure({ reason: r.error }); // los archivos quedan adjuntos para reintentar
        showAiResult(r.data);
      } catch (e) {
        // Sin `TypeError`: el cuerpo se rechazó antes de llegar a la acción (413 de Vercel).
        setFailure(readFailure("files", e, navigator.onLine));
      }
    });

  /** Texto de un Word/Excel/.txt: reemplaza lo pegado y sigue el flujo de texto. */
  const onText = (extracted: string, truncated: boolean) => {
    setText(extracted);
    setOfferAi(false);
    setFailure(null);
    if (truncated) toast.info(`El archivo tiene mucho texto: usamos los primeros ${MAX_CHARS} caracteres.`);
    else toast.success("Copiamos el texto del archivo. Revisalo y tocá «Leer rutina».");
  };

  const hasFiles = files.length > 0;

  const reviewSelected = () => {
    if (!found) return;
    const chosen = found.result.routines.filter((_, i) => found.selected[i]);
    if (chosen.length === 1) return void setDraft(aiImportToDraft(chosen[0], catalog)); // una sola: flujo de siempre
    if (chosen.length > 1) setMulti(buildMultiDraft(chosen, catalog));
  };

  const createAll = () =>
    startCreate(async () => {
      if (!multi || created) return;
      try {
        const r = await createRoutinesAction(multiDraftToInputs(multi));
        if (!r.ok) return void toast.error(r.error);
        setCreated(true);
        createdExercises.current = true;
        toast.success(`Creaste ${multi.routines.length} rutinas`);
        leaveTo("/routines");
      } catch {
        toast.error("No pudimos crear las rutinas. Revisá la conexión y probá de nuevo.");
      }
    });

  // Los pasos son una sola pantalla: cada uno arranca desde arriba.
  const step = editing ? "edit" : draft || multi ? "review" : found ? "found" : "text";
  useEffect(() => {
    window.scrollTo(0, 0); // en Chrome nuevo devuelve una promesa: no puede ser el valor del efecto
  }, [step]);

  if (draft && editing) {
    return <RoutineEditorScreen initial={importDraftToRoutine(draft, muscles)} pendingExercises={pendingExercises(draft)} onBackStep={() => setEditing(false)} />;
  }
  if (draft) {
    // Volver: a "Encontramos N rutinas" si vino de ahí; si no, al texto.
    return <ImportReview draft={draft} onChange={setDraft} onBack={() => setDraft(null)} onContinue={() => setEditing(true)} />;
  }
  if (multi) {
    return (
      <ImportReview
        draft={multi.review}
        onChange={(review) => setMulti({ ...multi, review })}
        onBack={() => setMulti(null)}
        onContinue={createAll}
        continueLabel={`Crear ${multi.routines.length} rutinas`}
        continuePending={creating || created}
        usedIn={routinesUsing(multi)}
      />
    );
  }
  if (found) {
    return (
      <RoutinesFound
        result={found.result}
        selected={found.selected}
        onChange={(selected) => setFound({ ...found, selected })}
        onBack={() => setFound(null)}
        onContinue={reviewSelected}
      />
    );
  }

  const withAi = hasFiles || offerAi;
  return (
    <>
      <PageHeader title="Importar rutina" parent="/routines" />
      <div className="grid grid-cols-1 gap-3">
        {failure ? (
          <div ref={failureRef} role="alert" className="tone-orange rounded-card p-4">
            <p className="text-ui-sm font-semibold">{failure.reason}</p>
            {failure.detail ? <p className="mt-1 text-ui-sm">{failure.detail}</p> : null}
          </div>
        ) : null}
        {offerAi && !hasFiles ? (
          <div ref={aiCardRef} tabIndex={-1} className="outline-none">
            <Card as="section" tone="green" title="No está en el formato de El Bravo">
              <p className="mt-1.5 text-ui-sm">
                La podemos leer con IA: entiende rutinas escritas de cualquier forma y vas a revisar todo antes de guardar.
              </p>
              <p className="mt-2 text-ui-xs text-on-tone">{PRIVACY}</p>
            </Card>
          </div>
        ) : null}
        <Card as="section" tone="green" label="Tu rutina">
          {hasFiles ? null : (
            <div className="mb-2.5">
              <Field label="Pegá tu rutina" htmlFor="import-text">
                <Textarea
                  rows={8}
                  value={text}
                  disabled={busy}
                  onChange={(e) => {
                    setText(e.target.value.slice(0, MAX_CHARS));
                    setOfferAi(false);
                    setFailure(null);
                  }}
                  placeholder={"Press de banca — 4×8 @ 60 kg\nRemo con barra — 3×10 @ 50 kg"}
                />
              </Field>
              <p className="mt-1 text-right text-ui-xs text-on-tone">
                {text.length}/{MAX_CHARS}
              </p>
            </div>
          )}
          <AttachFiles
            aiEnabled={aiEnabled}
            files={files}
            onFilesChange={(next) => {
              setFiles(next);
              setOfferAi(false);
              setFailure(null);
            }}
            onText={onText}
            disabled={aiPending}
            onPreparingChange={setPreparing}
          />
        </Card>
        {hasFiles ? <p className="text-ui-xs text-fg-muted">{PRIVACY}</p> : null}
        <p aria-live="polite" className="text-center text-ui-sm text-fg-muted">
          {aiPending ? `Leyendo la rutina. Puede tardar hasta ${AI_WAIT_S} segundos.` : ""}
        </p>
      </div>
      <BottomSlot slot="save">
        {withAi ? (
          <Button fullWidth size="lg" pending={aiPending} disabled={loading || preparing} onClick={hasFiles ? readFilesWithAi : readWithAi}>
            {aiPending ? "Leyendo" : "Leer con IA"}
          </Button>
        ) : (
          <Button fullWidth size="lg" disabled={!text.trim() || loading || busy} onClick={read}>
            Leer rutina
          </Button>
        )}
      </BottomSlot>
    </>
  );
}
