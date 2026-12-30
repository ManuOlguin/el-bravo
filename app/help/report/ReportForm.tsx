"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, EmptyState, Field, Textarea } from "@/src/components/ui";
import { focusFirst } from "@/src/features/account/focus";
import { REPORT_MAX, reportPhotoKey, screenName } from "@/src/features/account/problem-report";
import { readReportDraft, subscribeReportDraft, writeReportDraft } from "@/src/features/account/report-draft";
import { uploadFile } from "@/src/features/media";
import { useLeaveTo } from "@/src/lib/nav/back";
import { submitProblemReportAction } from "@/src/server/actions/support";
import { ReportPhoto } from "./ReportPhoto";

const EMPTY = "Escribí qué pasó antes de enviarlo.";

/** "Contanos un problema". `route` es la pantalla de donde viene; lo demás ya lo sabe el servidor. */
export function ReportForm({ route, fromError, version, device }: { route: string; fromError: boolean; version: string; device: string }) {
  const leaveTo = useLeaveTo();
  const [pending, startTransition] = useTransition();
  const text = useSyncExternalStore(subscribeReportDraft, readReportDraft, () => "");
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<{ message: string; offline: boolean } | null>(null);
  const [sent, setSent] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  /** La foto ya subida: "Reintentar" no la sube otra vez. */
  const photoKey = useRef<string | undefined>(undefined);

  const facts = [
    ["Pantalla", screenName(route)],
    ["Versión", version],
    ["Teléfono y navegador", device],
  ];

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setError(EMPTY);
      focusFirst(["text"], { text: EMPTY });
      return;
    }
    startTransition(async () => {
      try {
        if (photo && !photoKey.current) {
          const up = await uploadFile({ kind: "report" }, photo);
          if (!up.ok) return setFailure({ message: up.error, offline: !navigator.onLine });
          photoKey.current = reportPhotoKey(up.data.url);
        }
        const result = await submitProblemReportAction({ text, route, mediaKey: photoKey.current });
        if (!result.ok) {
          setError(result.fieldErrors?.text?.[0]);
          setFailure(result.fieldErrors?.text ? null : { message: result.error, offline: false });
          return;
        }
        writeReportDraft("");
        setSent(true);
      } catch {
        setFailure({ message: "Sin conexión. Lo que escribiste sigue acá.", offline: true });
      }
    });
  }

  if (sent)
    return (
      <div role="status">
        <EmptyState
          as="h2"
          pose="wave"
          title="Gracias. Lo leemos nosotros."
          description="Ya podés seguir con lo tuyo."
          action={
            <Button size="lg" fullWidth onClick={() => leaveTo(fromError ? route : "/help")}>
              Volver
            </Button>
          }
        />
      </div>
    );

  return (
    <>
      <form id="report-form" onSubmit={onSubmit} className="grid grid-cols-1 gap-3" noValidate>
        {fromError ? (
          <Card tone="gray" label="De dónde venís">
            <p className="text-ui-sm font-semibold break-words">Venís de: {screenName(route)}</p>
            <p className="text-ui-sm text-on-tone">No se pudo cargar la pantalla.</p>
          </Card>
        ) : null}
        <Field label="¿Qué pasó?" htmlFor="text" error={error}>
          <Textarea
            rows={5}
            maxLength={REPORT_MAX}
            value={text}
            onChange={(e) => {
              writeReportDraft(e.target.value);
              setError(undefined);
            }}
          />
        </Field>
        <ReportPhoto
          file={photo}
          onChange={(f) => {
            photoKey.current = undefined;
            setPhoto(f);
          }}
        />
        <Card tone="gray" title="Va con tu mensaje">
          <dl className="mt-2 grid gap-2">
            {facts.map(([what, value]) => (
              <div key={what} className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-ui-sm text-on-tone">{what}</dt>
                <dd className="ml-auto min-w-0 text-right text-ui-sm font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2.5 text-ui-xs text-on-tone">{photo ? "La foto se manda tal como la ves. Aparte de ella, no" : "No"} se mandan tus notas ni datos de otras personas.</p>
        </Card>
      </form>
      <BottomSlot slot="save">
        <div className="grid grid-cols-1 gap-2">
          {failure ? (
            <p role="alert" className="text-ui-sm font-bold">
              {failure.message}
            </p>
          ) : null}
          <p className="text-ui-xs text-fg-muted">Queda guardado en la app, con tu nombre. Lo leen quienes la administran.</p>
          <Button type="submit" form="report-form" size="lg" fullWidth pending={pending}>
            {failure?.offline ? "Reintentar" : "Enviar"}
          </Button>
        </div>
      </BottomSlot>
    </>
  );
}
