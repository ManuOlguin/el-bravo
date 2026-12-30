"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Field, Icon, Input, Sheet, cn, toast } from "@/src/components/ui";
import { saveWorkoutAsRoutineAction } from "@/src/server/actions/routines";

const NAME_MAX = 100;

/** "Guardar como rutina", para un entrenamiento que se armó sobre la marcha. Ya guardada, el mismo renglón lleva a la rutina. */
export function SaveAsRoutine({ activityId, defaultName, className }: { activityId: string; defaultName: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ routineId: string; name: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Al abrir queda elegido el nombre propuesto: escribir lo reemplaza.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.select(), 50);
    return () => clearTimeout(t);
  }, [open]);

  const save = async () => {
    setSaving(true);
    const r = await saveWorkoutAsRoutineAction(activityId, name).catch(() => null);
    setSaving(false);
    if (!r) return void toast.error("No pudimos conectarnos. Revisá tu conexión y probá de nuevo.");
    if (!r.ok) return r.fieldErrors ? setError(r.error) : void toast.error(r.error);
    setSaved(r.data);
    setOpen(false);
  };

  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-x-3 border-t border-fg/20 pt-1.5", className)}>
      {saved ? (
        <>
          <p role="status" className="min-w-[min(9rem,100%)] flex-1 text-ui-sm font-semibold break-words">
            Guardaste la rutina {saved.name}.
          </p>
          <Link href={`/routines/${saved.routineId}`} aria-label={`Ver la rutina ${saved.name}`} className="flex min-h-11 items-center gap-1 px-3.5 text-ui-sm font-bold text-on-tone">
            Ver
            <Icon name="chevron-right" size={16} />
          </Link>
        </>
      ) : (
        <Button variant="plain" size="sm" fullWidth onClick={() => setOpen(true)}>
          Guardar como rutina
        </Button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Guardar como rutina">
        <form
          className="grid grid-cols-1 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!saving) void save();
          }}
        >
          <Field label="Nombre" htmlFor="save-routine-name" error={error}>
            <Input
              ref={input}
              value={name}
              maxLength={NAME_MAX}
              autoComplete="off"
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <Button type="submit" size="lg" fullWidth pending={saving}>
            Guardar
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
