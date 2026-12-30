"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { ConfirmDanger } from "./ConfirmDanger";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Lo que borra: se muestra con `ConfirmDanger`. */
  danger?: boolean;
  /** Con `danger`: pide escribir esta palabra. */
  typeToConfirm?: string;
};

type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<ConfirmFn | null>(null);

/** Reemplazo de `window.confirm()`: `const ok = await confirm({ title, danger: true })`. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((o) => {
    // Si había otro confirm abierto, se resuelve como cancelado.
    resolver.current?.(false);
    setOpts(o);
    return new Promise<boolean>((res) => {
      resolver.current = res;
    });
  }, []);

  const close = (v: boolean) => {
    const res = resolver.current;
    resolver.current = null;
    res?.(v);
    setOpts(null);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <ConfirmDanger
        open={!!opts?.danger}
        title={opts?.title ?? ""}
        description={opts?.description}
        confirmLabel={opts?.confirmLabel ?? "Confirmar"}
        safeLabel={opts?.cancelLabel}
        typeToConfirm={opts?.typeToConfirm}
        onConfirm={() => close(true)}
        onClose={() => close(false)}
      />
      <Modal open={!!opts && !opts.danger} onClose={() => close(false)} title={opts?.title}>
        {opts?.description && <p className="mb-5 text-ui-sm text-fg-muted">{opts.description}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="plain" onClick={() => close(false)}>
            {opts?.cancelLabel ?? "Cancelar"}
          </Button>
          <Button onClick={() => close(true)} autoFocus>
            {opts?.confirmLabel ?? "Confirmar"}
          </Button>
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const c = useContext(Ctx);
  if (!c) throw new Error("useConfirm requiere <ConfirmProvider>");
  return c;
}
