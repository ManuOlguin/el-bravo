"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Icon, Sheet, Textarea, toast } from "@/src/components/ui";
import { PRIVATE_NOTE_MAX, PUBLIC_NOTE_MAX } from "@/src/schemas/workout";
import { saveWorkoutNotesAction } from "@/src/server/actions/activities";
import { clip, PRIVATE_PLACEHOLDER, PUBLIC_PLACEHOLDER, publicHelp } from "./notes-view";

/** La cuenta de caracteres aparece cuando ya importa. */
const COUNT_FROM = 200;

export type NotesValue = { publicNote: string | null; privateNote: string | null };

/**
 * Cómo se escriben las dos notas de un entrenamiento. Hoy: una hoja con los dos campos (opción A de la lámina 5a).
 * Todo lo demás la abre y espera `onClose`; si cambia la forma de escribir, cambia este archivo y nada más.
 */
export function WorkoutNotesEditor({
  open,
  onClose,
  activityId,
  title,
  initial,
  audience,
  focus = "public",
}: {
  open: boolean;
  onClose(): void;
  activityId: string;
  /** "Empuje": la hoja se titula "Notas de Empuje". */
  title: string;
  initial: NotesValue;
  /** "Lo ven Nacho, Juli y 7 más." */
  audience: string | null;
  focus?: "public" | "private";
}) {
  const router = useRouter();
  const [pub, setPub] = useState(initial.publicNote ?? "");
  const [priv, setPriv] = useState(initial.privateNote ?? "");
  const [saving, setSaving] = useState(false);
  const pubRef = useRef<HTMLTextAreaElement>(null);
  const privRef = useRef<HTMLTextAreaElement>(null);

  // Lo guardado cambió (se guardó acá o en otra pestaña): se parte de eso. Cerrar la hoja sin guardar NO borra lo escrito:
  // `Sheet` no pregunta al cerrarse, así que al volver a abrirla el texto sigue ahí.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- se sincroniza con lo guardado */
    setPub(initial.publicNote ?? "");
    setPriv(initial.privateNote ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initial.publicNote, initial.privateNote]);

  // Al abrir, el cursor va al campo que se tocó.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => (focus === "private" ? privRef : pubRef).current?.focus(), 50);
    return () => clearTimeout(t);
  }, [open, focus]);

  const save = async () => {
    setSaving(true);
    const r = await saveWorkoutNotesAction(activityId, { publicNote: pub, privateNote: priv }).catch(() => null);
    setSaving(false);
    if (!r) return void toast.error("No pudimos conectarnos. Revisá tu conexión y probá de nuevo.");
    if (!r.ok) return void toast.error(r.error);
    router.refresh();
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Notas de ${title}`}>
      <div className="grid grid-cols-1 gap-4">
        <Field label="Para tus amigos" htmlFor="note-public" hint={publicHelp(audience)}>
          <Textarea id="note-public" ref={pubRef} rows={3} value={pub} maxLength={PUBLIC_NOTE_MAX} placeholder={PUBLIC_PLACEHOLDER} onChange={(e) => setPub(clip(e.target.value, PUBLIC_NOTE_MAX))} />
          {pub.length >= COUNT_FROM ? (
            <p className="text-right text-ui-xs text-fg-muted tabular-nums">
              {pub.length} de {PUBLIC_NOTE_MAX}
            </p>
          ) : null}
        </Field>
        <Field
          label={
            <span className="inline-flex items-center gap-1.5">
              <Icon name="lock" size={14} />
              Solo para vos
            </span>
          }
          htmlFor="note-private" hint="No la ve nadie más.">
          <Textarea id="note-private" ref={privRef} rows={3} value={priv} maxLength={PRIVATE_NOTE_MAX} placeholder={PRIVATE_PLACEHOLDER} onChange={(e) => setPriv(clip(e.target.value, PRIVATE_NOTE_MAX))} />
        </Field>
        <Button size="lg" fullWidth pending={saving} onClick={() => void save()}>
          Guardar
        </Button>
      </div>
    </Sheet>
  );
}

