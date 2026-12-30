"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button, ConfirmDanger, InlineNotice, Sheet, Skeleton, toastResult } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { disqualifyMemberAction, type DisqualifyPreview, previewDisqualificationAction, previewUndoDisqualificationAction, undoDisqualificationAction } from "@/src/server/actions/groups";
import type { ActionResult } from "@/src/server/http/result";
import { orOffline } from "./offline";
import { awardLines, changedRows } from "./result-change";

type Props = {
  seasonId: string;
  seasonName: string;
  person: { userId: string; name: string };
  /** `disqualify` es para una temporada cerrada: en juego se anula al expulsar. */
  mode: "disqualify" | "undo";
  open: boolean;
  onClose(): void;
};

/** Anular los puntos de alguien, o devolvérselos, viendo antes cómo queda la tabla. */
export function DisqualifySheet(props: Props) {
  return props.mode === "undo" ? <Undo {...props} /> : <Annul {...props} />;
}

function useRun({ seasonId, person, onClose }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: typeof disqualifyMemberAction) =>
    start(async () => {
      if (!toastResult(await orOffline(action(seasonId, person.userId)))) return;
      onClose();
      closeSheetThen(() => router.refresh());
    });
  return { pending, run };
}

function usePreview({ open, seasonId, person }: Props, action: typeof previewDisqualificationAction) {
  const [preview, setPreview] = useState<ActionResult<DisqualifyPreview> | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void orOffline(action(seasonId, person.userId)).then((r) => live && setPreview(r));
    return () => {
      live = false;
      setPreview(null); // la próxima vez se pide de nuevo: la tabla pudo cambiar
    };
  }, [open, seasonId, person.userId, action]);
  return preview;
}

function Undo(props: Props) {
  const { seasonName, person, open, onClose } = props;
  const { pending, run } = useRun(props);
  const preview = usePreview(props, previewUndoDisqualificationAction);
  const title = `¿Devolverle los puntos a ${person.name}?`;
  if (preview && !preview.ok) return <Failed open={open} onClose={onClose} title={title} error={preview.error} />;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="text-ui-sm text-fg-muted">
        <p>Recupera sus puntos en {seasonName}.</p>
        <Preview change={preview?.data} />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-2">
        <Button size="lg" fullWidth pending={pending} onClick={() => run(undoDisqualificationAction)}>
          Devolver los puntos
        </Button>
        <Button variant="plain" fullWidth disabled={pending} onClick={onClose}>
          Dejar como está
        </Button>
      </div>
    </Sheet>
  );
}

function Failed({ open, onClose, title, error }: { open: boolean; onClose(): void; title: string; error: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <InlineNotice kind="danger">{error}</InlineNotice>
      <Button variant="secondary" fullWidth className="mt-4" onClick={onClose}>
        Cerrar
      </Button>
    </Sheet>
  );
}

function Preview({ change }: { change?: DisqualifyPreview }) {
  if (change?.hidden) return null; // con los puntos tapados tampoco se ve cómo queda
  return (
    <>
      <h3 className="mt-4 font-bold text-fg">Así queda la tabla</h3>
      {change ? <Changes change={change} /> : <Loading />}
    </>
  );
}

function Annul(props: Props) {
  const { seasonName, person, open, onClose } = props;
  const { pending, run } = useRun(props);
  const preview = usePreview(props, previewDisqualificationAction);
  const title = `¿Anular los puntos de ${person.name}?`;
  if (preview && !preview.ok) return <Failed open={open} onClose={onClose} title={title} error={preview.error} />;
  return (
    <ConfirmDanger
      open={open}
      onClose={onClose}
      title={title}
      description={
        <>
          <p>
            Queda sin puntos ni premios en {seasonName}, y en la tabla todos ven la marca «Descalificado».
          </p>
          <Preview change={preview?.data} />
        </>
      }
      confirmLabel="Anular sus puntos"
      safeLabel="No anular"
      pending={pending}
      onConfirm={() => run(disqualifyMemberAction)}
    />
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Calculando cómo queda la tabla" className="mt-2 grid grid-cols-1 gap-2">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

function Changes({ change }: { change: DisqualifyPreview }) {
  const rows = changedRows(change);
  const awards = awardLines(change.awards);
  if (!rows.length && !awards.length) return <p className="mt-1">Los demás quedan igual.</p>;
  return (
    <ul className="mt-2 grid grid-cols-1 gap-2">
      {rows.map((r) => (
        <li key={r.userId}>
          <b className="block text-fg wrap-anywhere">{r.text}</b>
          <span className="block text-ui-xs">{r.was}</span>
        </li>
      ))}
      {awards.map((text) => (
        <li key={text} className="text-fg wrap-anywhere">
          {text}
        </li>
      ))}
    </ul>
  );
}
