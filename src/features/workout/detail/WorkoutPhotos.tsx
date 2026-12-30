"use client";
import { useState } from "react";
import { PhotoViewer, type GridPhoto } from "@/src/features/media";

/** Las fotos de un entrenamiento: una grande, y al tocarla el visor con todas. */
export function WorkoutPhotos({ photos, onDelete }: { photos: GridPhoto[]; onDelete?(id: string): Promise<boolean> }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = photos.length;
  if (n === 0) return null;
  const [first] = photos;
  return (
    <>
      <button type="button" aria-label={n === 1 ? "Ver la foto en grande" : `Ver las ${n} fotos`} onClick={() => setOpen(0)} className="relative block w-full overflow-hidden rounded-card bg-surface-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- fotos del bucket (R2), sin optimizador */}
        <img src={first.url || first.thumbUrl || undefined} alt="" decoding="async" className="aspect-[12/7] w-full object-cover" />
        {n > 1 && <span className="absolute right-2.5 bottom-2.5 rounded-full bg-bg/85 px-3 py-1 text-ui-sm font-bold">1 de {n}</span>}
      </button>
      {open !== null && <PhotoViewer photos={photos} index={Math.min(open, n - 1)} onIndex={setOpen} onClose={() => setOpen(null)} onDelete={onDelete} />}
    </>
  );
}
