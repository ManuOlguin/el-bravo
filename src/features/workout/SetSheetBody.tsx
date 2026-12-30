import { useId } from "react";
import { Button } from "@/src/components/ui";

/** La hoja de una serie, en el editor, en vivo y al registrar: quitarla, arriba de todo, y qué tipo de serie es. */
export function SetSheetBody({ onRemove, children }: { /** `null`: es la única y no se puede quitar. */ onRemove: (() => void) | null; children: React.ReactNode }) {
  const kinds = useId();
  return (
    <>
      {onRemove ? (
        <Button variant="danger" icon="trash" fullWidth onClick={onRemove}>
          Borrar esta serie
        </Button>
      ) : (
        <p className="text-ui-xs text-fg-muted">Es la única serie. Para sacarla, quitá el ejercicio.</p>
      )}
      <h3 id={kinds} className="mt-5 mb-1 text-ui-xs text-fg-muted">
        Tipo de serie
      </h3>
      <div role="group" aria-labelledby={kinds} className="-mx-2 grid gap-1">
        {children}
      </div>
    </>
  );
}
