"use client";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { Button, InlineNotice, Sheet, Skeleton, toast } from "@/src/components/ui";
import { routineToText } from "@/src/features/routines-share/format";
import type { RoutineForEditor } from "@/src/schemas/routine";
import { getRoutineForEditorAction, setRoutineVisibilityAction } from "@/src/server/actions/routines";

const OFFLINE = "No pudimos conectarnos. Revisá tu conexión y probá de nuevo.";
const subscribe = () => () => {};
const canShareNatively = () => typeof navigator.share === "function";
const noNativeShareOnServer = () => false;

type Props = {
  routineId: string;
  name: string;
  visibility: "private" | "public";
  isOwner: boolean;
  /** Ya cargada: la de otra persona no se puede pedir al servidor. */
  routine?: RoutineForEditor;
  shareUrl: string | null;
  open: boolean;
  onClose(): void;
  onMadePublic?(shareUrl: string): void;
};

/** La rutina como texto. Dice qué lleva el link y quién la ve. */
export function RoutineShareSheet({ open, ...props }: Props) {
  return (
    <Sheet open={open} onClose={props.onClose} title={`Compartir ${props.name}`}>
      {open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ routineId, name, visibility, isOwner, routine: given, shareUrl, onClose, onMadePublic }: Omit<Props, "open">) {
  const [routine, setRoutine] = useState<RoutineForEditor | null>(given ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [madeUrl, setMadeUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nativeShare = useSyncExternalStore(subscribe, canShareNatively, noNativeShareOnServer);

  useEffect(() => {
    if (given) return;
    let cancelled = false;
    getRoutineForEditorAction(routineId)
      .then((r) => {
        if (cancelled) return;
        if (r.ok) setRoutine(r.data);
        else setError(r.error);
      })
      .catch(() => {
        if (!cancelled) setError(OFFLINE);
      });
    return () => {
      cancelled = true;
    };
  }, [given, routineId, attempt]);

  const isPublic = visibility === "public" || madeUrl !== null;
  const url = shareUrl ?? madeUrl ?? undefined;
  const text = routine ? routineToText(routine, { url }) : null;

  // El texto ya está: `share` y `writeText` se llaman directo en el toque. Con un `await` antes, iOS Safari los rechaza.
  const send = async () => {
    if (!text) return;
    try {
      await navigator.share({ title: name, text });
      onClose();
    } catch (e) {
      if ((e as { name?: string }).name === "AbortError") return;
      toast.error("No pudimos abrir el menú para compartir. Copiá el texto.");
    }
  };
  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copiaste la rutina: pegala en WhatsApp");
      onClose();
    } catch {
      toast.error("No pudimos copiar. Mantené apretado el texto para copiarlo.");
    }
  };
  const makePublic = () =>
    start(async () => {
      try {
        const r = await setRoutineVisibilityAction(routineId, "public");
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        toast.success(`${name} ahora es pública`);
        if (r.data.shareUrl) {
          setMadeUrl(r.data.shareUrl);
          onMadePublic?.(r.data.shareUrl);
        }
      } catch {
        toast.error(OFFLINE);
      }
    });

  if (error)
    return (
      <InlineNotice
        kind="danger"
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}
          >
            Reintentar
          </Button>
        }
      >
        {error}
      </InlineNotice>
    );

  return (
    <>
      {text ? (
        <pre
          tabIndex={0}
          aria-label="Texto de la rutina"
          className="max-h-[200px] overflow-y-auto rounded-2xl bg-well px-3.5 py-3 font-sans text-ui-xs break-words whitespace-pre-wrap"
        >
          {text}
        </pre>
      ) : (
        <div aria-busy="true">
          <Skeleton className="h-[200px] w-full" />
          <span className="sr-only">Cargando…</span>
        </div>
      )}
      <div className="mt-3.5 grid grid-cols-1 gap-2">
        <Button size="lg" fullWidth disabled={!text} onClick={() => void copy()}>
          Copiar texto
        </Button>
        {nativeShare ? (
          <Button size="lg" fullWidth variant="secondary" icon="share" disabled={!text} onClick={() => void send()}>
            Enviar
          </Button>
        ) : null}
      </div>
      <p className="mt-3.5 text-ui-sm text-fg-muted">
        {!isOwner
          ? "Es pública: el texto lleva el link a la rutina."
          : isPublic
            ? "Es pública: el texto lleva el link. Aparece en tu perfil y cualquiera con cuenta la puede ver y copiar."
            : "Es privada: va solo el texto. Si la hacés pública, suma el link, aparece en tu perfil y cualquiera con cuenta la puede ver y copiar."}
      </p>
      {isOwner && !isPublic ? (
        <Button variant="plain" fullWidth className="mt-1" pending={pending} onClick={makePublic}>
          Hacerla pública
        </Button>
      ) : null}
    </>
  );
}
