"use client";
import { useEffect, useRef } from "react";
import { IconButton } from "@/src/components/ui";
import { useSheetHistory } from "@/src/lib/nav/back";

/** Capa a pantalla entera sobre `<dialog>`: foco adentro, y atrás la cierra como a una hoja. */
export function PickerLayer({ open, onClose, title, detail, children }: { open: boolean; onClose(): void; title: string; detail?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useSheetHistory(open, onClose);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // `close` se propaga por el árbol de React: cerrar una hoja de adentro no cierra el selector.
      onClose={(e) => {
        if (e.target === ref.current && !ref.current.open) onClose();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-bg p-0 text-fg"
    >
      {open && (
        <div className="mx-auto flex h-full max-w-screen-sm flex-col pt-safe">
          <div className="shrink-0 px-4 pt-4">
            {/* No es `PageHeader`: su flecha pregunta por los cambios de la pantalla de abajo, y acá solo se cierra la capa. */}
            <header className="-mx-4 -mt-4 mb-3 flex min-h-15 items-center gap-x-1 px-2 py-1">
              <IconButton icon="chevron-left" label="Volver" onClick={onClose} />
              <div className="min-w-0 flex-1">
                <h1 className="font-title text-[min(1.5rem,8.4vw)] leading-tight break-words">{title}</h1>
                {detail ? <p className="text-ui-sm text-fg-muted">{detail}</p> : null}
              </div>
            </header>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
