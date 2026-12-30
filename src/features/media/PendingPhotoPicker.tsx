"use client";
import { useRef } from "react";
import { Button, Icon, toast } from "@/src/components/ui";
import { MAX_ACTIVITY_PHOTOS } from "@/src/server/media/keys";
import { FileThumb } from "./FileThumb";

/**
 * Selector de fotos para el formulario de entrenamiento, antes de que exista la actividad.
 * Solo guarda `File`s: la subida la hace `uploadPendingPhotos` después de crear la actividad.
 */
export function PendingPhotoPicker({
  value,
  onChange,
  max = MAX_ACTIVITY_PHOTOS,
}: {
  value: File[];
  onChange(files: File[]): void;
  max?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const remaining = max - value.length;

  const add = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || f.type === "");
    if (picked.length === 0) return;
    if (picked.length > remaining) toast.info(`Podés agregar hasta ${max} fotos.`);
    onChange([...value, ...picked.slice(0, Math.max(0, remaining))]);
  };

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 grid grid-cols-2 gap-2">
          {value.map((file, i) => (
            <li key={`${file.name}-${file.lastModified}-${i}`} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-well">
              <FileThumb file={file} />
              {/* El círculo mide 32; el toque, 44. */}
              <button type="button" aria-label={`Quitar la foto ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute top-0 right-0 grid h-11 w-11 place-items-center">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-bg/85">
                  <Icon name="close" size={18} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {remaining > 0 && (
        <Button variant="secondary" icon="camera" fullWidth onClick={() => input.current?.click()}>
          {value.length === 0 ? "Foto" : "Sumar otra foto"}
        </Button>
      )}
      {value.length > 0 && (
        <p className="mt-1.5 text-ui-xs text-fg-muted">
          {value.length} de {max} fotos
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
