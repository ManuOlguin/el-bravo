"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Card, Modal, PageHeader, Segmented, toast, toastResult } from "@/src/components/ui";
import { orOffline } from "@/src/features/group/offline";
import { useLeaveTo } from "@/src/lib/nav/back";
import { publishSeasonResultsAction, requestResultsPdfAction } from "@/src/server/actions/seasons";
import { saveFile } from "./save-file";

type Format = "pdf" | "json";
type Sheet = "award" | "podium" | "table";
type Props = {
  groupId: string;
  groupName: string;
  seasonId: string;
  seasonName: string;
  /** Cuántos premios tiene: una hoja por cada uno. */
  awards: number;
  published: boolean;
  /** Un admin ya vio los resultados. */
  opened: boolean;
  sample: { name: string; detail: string } | null;
};

/** Bajar los resultados para entregarlos en persona. Hasta bajarlo no se ve quién ganó. */
export function PdfScreen({ groupId, groupName, seasonId, seasonName, awards, published, opened, sample }: Props) {
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const [sheet, setSheet] = useState<Sheet>(sample ? "award" : "podium");
  const [ready, setReady] = useState<{ file: File; format: Format } | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, startSave] = useTransition();
  const [format, setFormat] = useState<Format>("pdf");
  const [publishing, startPublish] = useTransition();

  const download = (format: Format) => {
    setFormat(format);
    startSave(async () => {
      const r = await orOffline(requestResultsPdfAction(seasonId, format)); // un link nuevo cada vez: sirve una sola
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      try {
        const { file, canShare } = await saveFile(r.data);
        setReady(canShare ? { file, format } : null);
        toast.success(`Se descargó ${r.data.fileName}`);
        router.refresh();
      } catch (e) {
        toast.error(e instanceof TypeError || !(e instanceof Error) ? "No se pudo descargar. Probá de nuevo." : e.message);
      }
    });
  };
  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("No pudimos compartirlo.");
    }
  };
  const publish = () =>
    startPublish(async () => {
      if (toastResult(await orOffline(publishSeasonResultsAction(seasonId, "in_person")))) leaveTo(`/group/${groupId}`);
    });

  const options = [...(sample ? [{ id: "award" as const, label: "Premio" }] : []), { id: "podium" as const, label: "Podio" }, { id: "table" as const, label: "Tabla" }];
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Resultados en PDF" detail={`${seasonName} · ${groupName}`} parent={`/group/${groupId}`} />
      <div className="grid grid-cols-1 gap-3">
        <Card as="section" tone="blue" title="Para entregar en persona" className="game-season-low">
          <div className="mt-2 grid grid-cols-1 gap-2 text-ui-sm">
            {awards ? (
              <p>
                <b>{awards === 1 ? "1 hoja de premio" : `${awards} hojas de premios`}</b>, {awards === 1 ? "" : "una por premio, "}para recortar o ensobrar. Abajo, el segundo y el tercero.
              </p>
            ) : null}
            <p>
              <b>El podio</b>, en una hoja.
            </p>
            <p>
              <b>La tabla completa</b> y los números de cada uno.
            </p>
            <p>
              <b>La temporada en números</b>.
            </p>
          </div>
        </Card>
        <Card as="section" title="Así sale cada hoja">
          <Segmented<Sheet> label="Qué hoja ver" options={options} value={sheet} onChange={setSheet} className="mt-2.5" />
          <Paper sheet={sheet} sample={sample} footer={`${groupName} · ${seasonName}`} />
        </Card>

        <div className="text-center">
          <Button size="lg" fullWidth pending={saving && format === "pdf"} disabled={saving || publishing} onClick={() => download("pdf")}>
            Descargar PDF
          </Button>
          <Button variant="secondary" fullWidth className="mt-3" pending={saving && format === "json"} disabled={saving || publishing} onClick={() => download("json")}>
            Descargar datos
          </Button>
          <p className="mt-2 text-ui-xs text-fg-muted">Todo lo del PDF en un archivo, para dárselo a una IA.</p>
          {published || opened ? null : <p className="mt-2 text-ui-xs text-fg-muted">El grupo va a ver que los abriste.</p>}
          {ready ? (
            <Button variant="secondary" fullWidth className="mt-3" onClick={() => void share(ready.file)}>
              {ready.format === "pdf" ? "Compartir PDF" : "Compartir datos"}
            </Button>
          ) : null}
          {published ? null : (
            <>
              <Button variant="secondary" fullWidth className="mt-3" disabled={saving} onClick={() => setAsking(true)}>
                Publicar los resultados
              </Button>
              <p className="mt-2 text-ui-xs text-fg-muted">Después de la entrega, para que se vean en la app.</p>
            </>
          )}
        </div>
      </div>
      <Modal open={asking} onClose={() => setAsking(false)} title="¿Publicar los resultados?">
        <p className="text-ui-sm text-fg-muted">Todo el grupo los va a ver en la app. Si todavía no los entregaste en persona, esperá.</p>
        <div className="mt-5 grid grid-cols-1 gap-2">
          <Button size="lg" fullWidth pending={publishing} onClick={publish}>
            Publicar
          </Button>
          <Button variant="plain" fullWidth disabled={publishing} onClick={() => setAsking(false)}>
            Todavía no
          </Button>
        </div>
      </Modal>
    </div>
  );
}

const HIDDEN = <span className="font-number">?</span>;

/** Una hoja de muestra. Donde van los nombres y los números hay "?": mostrarlos sería abrir los resultados sin que el grupo lo sepa. */
function Paper({ sheet, sample, footer }: { sheet: Sheet; sample: Props["sample"]; footer: string }) {
  return (
    <div className="mx-auto mt-3 flex min-h-96 w-full max-w-80 flex-col rounded-lg bg-cream p-4 text-center text-on-primary wrap-anywhere">
      <div className="flex flex-1 flex-col justify-center">
        {sheet === "award" && sample ? (
          <>
            <div className="rounded-xl border-2 border-dashed border-on-primary px-3 py-8">
              <p className="text-ui-xs font-semibold">Premio</p>
              <p className="mt-1 font-title text-[length:min(1.5rem,6.5vw)] leading-tight">{sample.name}</p>
              <p className="text-[length:min(0.8125rem,4.5vw)]">{sample.detail}</p>
              <p className="mt-4 text-ui-xl">{HIDDEN}</p>
            </div>
            <p className="mt-4 text-ui-xs">Recortá por la línea punteada.</p>
            {[2, 3].map((n) => (
              <p key={n} className="mt-2 flex gap-3 text-ui-sm">
                <span>{n}.º</span>
                <span className="flex-1 text-left">{HIDDEN}</span>
              </p>
            ))}
          </>
        ) : sheet === "podium" ? (
          <>
            <p className="font-title text-ui-lg">El podio</p>
            {[1, 2, 3].map((n) => (
              <div key={n} className="mt-4">
                <p className="text-ui-sm font-semibold">{n}.º</p>
                <p className="text-ui-lg">{HIDDEN}</p>
              </div>
            ))}
          </>
        ) : (
          <div className="self-stretch">
            <p className="mb-3 font-title text-ui-lg">Tabla completa</p>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <p key={n} className="flex gap-3 py-1.5 text-ui-sm">
                <span>{n}.º</span>
                <span className="flex-1 text-left">{HIDDEN}</span>
                {HIDDEN}
              </p>
            ))}
          </div>
        )}
      </div>
      <p className="mt-4 text-ui-xs">{footer}</p>
    </div>
  );
}
