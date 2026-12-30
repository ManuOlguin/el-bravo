"use client";
import { useEffect, useId, useState } from "react";
import { Button } from "./Button";
import { cn } from "./cn";
import { Field, Input } from "./form";
import { Sheet } from "./Sheet";

/** La palabra escrita vale sin importar mayúsculas ni espacios de más (el teclado del teléfono los pone solo). */
export function typedMatches(typed: string, word: string | undefined): boolean {
  return !word || typed.trim().toLocaleUpperCase("es-AR") === word.trim().toLocaleUpperCase("es-AR");
}

type Props = {
  title: string;
  description?: React.ReactNode;
  /** Lo que borra: "Borrar la rutina". */
  confirmLabel: string;
  /** La salida segura: "No, dejarla". */
  safeLabel?: string;
  /** Pide escribir esta palabra antes de aceptar. */
  typeToConfirm?: string;
  pending?: boolean;
  onConfirm(): void;
  onClose(): void;
};

function Body({ description, confirmLabel, safeLabel = "Cancelar", typeToConfirm, pending, onConfirm, onClose }: Props) {
  const id = useId();
  const [typed, setTyped] = useState("");
  // Recién abierta no acepta toques: el que la abrió puede haber sido un doble toque.
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSettling(false), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={cn(settling && "pointer-events-none")}>
      {description ? <div className="text-ui-sm text-fg-muted">{description}</div> : null}
      {typeToConfirm ? (
        <Field label={`Para confirmar, escribí ${typeToConfirm}`} htmlFor={id} className="mt-4">
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </Field>
      ) : null}
      <Button
        variant="danger"
        fullWidth
        className="mt-6"
        pending={pending}
        disabled={!typedMatches(typed, typeToConfirm)}
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
      {/* El seguro es grande y va al pie: ahí estaba el dedo si lo que abrió la hoja estaba abajo. */}
      <Button size="lg" fullWidth className="mt-3 min-h-24" disabled={pending} onClick={onClose}>
        {safeLabel}
      </Button>
    </div>
  );
}

/** Confirmar algo que borra. Nunca se usa para lo que se puede deshacer: eso lleva un toast con "Deshacer". */
export function ConfirmDanger({ open, ...props }: Props & { open: boolean }) {
  return (
    <Sheet open={open} onClose={props.onClose} title={props.title}>
      {/* Se monta al abrir: la palabra escrita y la espera arrancan de cero cada vez. */}
      {open ? <Body {...props} /> : null}
    </Sheet>
  );
}
