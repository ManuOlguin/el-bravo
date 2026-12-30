"use client";
import { useEffect, useRef, useState } from "react";
import { Button, ConfirmDanger, Icon, Modal, cn, toast } from "@/src/components/ui";

export type GridPhoto = { id?: string; url: string; thumbUrl?: string | null };

/**
 * Fotos de una actividad en grilla (las que van de a dos usan la miniatura si existe). Al tocar una se abre un visor
 * (`PhotoViewer`). Si se pasa `onDelete`, el visor ofrece borrar (con confirmación).
 */
export function PhotoGrid({
  photos,
  onDelete,
  className,
}: {
  photos: GridPhoto[];
  /** `false` si no se pudo: el visor se queda en la foto. */
  onDelete?(id: string): Promise<boolean>;
  className?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;
  const n = photos.length;
  /** Ocupa todo el ancho: ahí la miniatura (400 px) se ve pixelada. */
  const wide = (i: number) => n === 1 || (n === 3 && i === 0);

  return (
    <>
      <div className={cn("grid gap-1 overflow-hidden rounded-card", n > 1 && "grid-cols-2", className)}>
        {photos.map((p, i) => (
          <button
            key={p.id ?? p.url}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Ver foto ${i + 1} de ${n}`}
            className={cn(
              "relative overflow-hidden bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
              n === 1 ? "aspect-[4/3]" : "aspect-square",
              n === 3 && i === 0 && "col-span-2 aspect-[2/1]"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- fotos del bucket (R2), sin optimizador */}
            <img src={(wide(i) ? null : p.thumbUrl) || p.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {open !== null && (
        <PhotoViewer
          photos={photos}
          index={Math.min(open, n - 1)}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          onDelete={onDelete}
        />
      )}
    </>
  );
}

/** La foto en grande, con anterior y siguiente (también deslizando y con las flechas). Con `onDelete` ofrece borrarla. */
export function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
  onDelete,
}: {
  photos: GridPhoto[];
  index: number;
  onIndex(i: number): void;
  onClose(): void;
  onDelete?(id: string): Promise<boolean>;
}) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = photos.length;
  const photo = photos[index];
  const go = (d: number) => onIndex((index + d + n) % n);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (n < 2) return;
      if (e.key === "ArrowLeft") onIndex((index - 1 + n) % n);
      if (e.key === "ArrowRight") onIndex((index + 1) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, n, onIndex]);

  const remove = async () => {
    if (!onDelete || !photo.id) return;
    setDeleting(true);
    try {
      const deleted = await onDelete(photo.id);
      setAsking(false);
      if (!deleted) return;
      if (n <= 1) onClose();
      else if (index === n - 1) onIndex(index - 1);
    } catch {
      toast.error("No pudimos borrar la foto. Probá de nuevo.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Foto ${index + 1} de ${n}`} variant="sheet" className="sm:max-w-screen-md">
      <div
        className="overflow-hidden rounded-[18px] bg-well"
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          const end = e.changedTouches[0]?.clientX;
          if (start == null || end == null || n < 2) return;
          if (end - start < -50) go(1);
          else if (end - start > 50) go(-1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- fotos del bucket (R2), sin optimizador */}
        <img src={photo.url} alt={`Foto ${index + 1} de ${n}`} className="max-h-[60dvh] w-full object-contain select-none" draggable={false} />
      </div>
      {n > 1 && (
        <div className="mt-3 flex flex-wrap gap-2.5 *:min-w-[min(100%,8.5rem)] *:flex-1">
          <Button variant="secondary" icon="chevron-left" onClick={() => go(-1)}>
            Anterior
          </Button>
          <Button variant="secondary" onClick={() => go(1)}>
            Siguiente
            <Icon name="chevron-right" size={18} />
          </Button>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2.5 *:min-w-[min(100%,8.5rem)] *:flex-1">
        <Button variant="plain" onClick={onClose}>
          Cerrar
        </Button>
        {onDelete && photo.id && (
          <Button variant="plain" className="text-danger" onClick={() => setAsking(true)}>
            Borrar foto
          </Button>
        )}
      </div>
      <ConfirmDanger open={asking} title="¿Borrar esta foto?" confirmLabel="Borrar foto" safeLabel="No borrar" pending={deleting} onConfirm={() => void remove()} onClose={() => setAsking(false)} />
    </Modal>
  );
}
