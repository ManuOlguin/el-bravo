"use client";
import { useEffect, useId, useRef } from "react";
import { useSheetHistory, useSheetLinks } from "@/src/lib/nav/back";
import { IconButton } from "./Button";
import { cn } from "./cn";

export type ModalProps = {
  open: boolean;
  onClose(): void;
  title?: string;
  children: React.ReactNode;
  className?: string;
  variant?: "center" | "sheet";
};

let scrollLocks = 0;
let savedOverflow = "";

/**
 * Diálogo modal sobre `<dialog>` nativo: foco atrapado, Esc y tap afuera cierran.
 * `variant="sheet"` lo muestra como bottom sheet en mobile y centrado desde `sm:`.
 */
export function Modal({ open, onClose, title, children, className, variant = "center" }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Atrás cierra la hoja, y un link de adentro la cierra antes de navegar.
  useSheetHistory(open, onClose);
  const onLinkCapture = useSheetLinks();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Evita que la página de fondo scrollee mientras el diálogo está abierto (iOS).
  // Con contador: si se cierran varios diálogos anidados a la vez, el orden de los cleanups no deja el lock pegado.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    if (scrollLocks++ === 0) {
      savedOverflow = root.style.overflow;
      root.style.overflow = "hidden";
    }
    return () => {
      if (--scrollLocks === 0) root.style.overflow = savedOverflow;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClickCapture={onLinkCapture}
      aria-labelledby={title ? titleId : undefined}
      // React propaga `close` por el árbol de componentes: sin este chequeo, cerrar un diálogo anidado
      // (p. ej. el "?" dentro del ExercisePicker) cierra también el de afuera.
      onClose={(e) => {
        // El evento llega un rato después de cerrar: si mientras tanto se volvió a abrir, es viejo y no hay que cerrarlo.
        if (e.target === ref.current && !ref.current.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "max-h-[90dvh] overflow-hidden bg-surface-2 p-0 text-fg outline-none backdrop:bg-scrim/60",
        variant === "sheet"
          ? "mx-0 mt-auto mb-0 w-full max-w-none animate-sheet-in rounded-t-sheet pb-safe sm:m-auto sm:max-w-lg sm:animate-modal-in sm:rounded-sheet sm:pb-0"
          : "m-auto w-[calc(100%-2rem)] max-w-md animate-modal-in rounded-sheet",
        className
      )}
    >
      <div className="flex max-h-[90dvh] flex-col">
        {title && (
          <div className="flex shrink-0 items-start justify-between gap-2 pt-4 pr-[min(0.75rem,12px)] pb-1 pl-[min(1.25rem,20px)]">
            {/* Los márgenes no crecen con la letra: el título se queda con ese ancho. Baja de renglón entre palabras; una palabra se parte solo si no entra sola (letra grande). */}
            <h2 id={titleId} className="min-w-0 py-2.5 font-title text-ui-lg [overflow-wrap:anywhere]">
              {title}
            </h2>
            <IconButton label="Cerrar" icon="close" onClick={onClose} />
          </div>
        )}
        <div className={cn("min-h-0 overflow-y-auto overscroll-contain px-5 pb-5", title ? "pt-2" : "pt-5")}>{children}</div>
      </div>
    </dialog>
  );
}
