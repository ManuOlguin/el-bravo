"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, Input, Sheet, toastResult, type ButtonProps } from "@/src/components/ui";
import { closeSheetThen, useLeaveTo } from "@/src/lib/nav/back";
import { joinGroupAction } from "@/src/server/actions/groups";

/** Entrar con un código. Con `onJoined` está en una hoja: se cierra sola al entrar. Sin él, es `/groups/join`. */
export function JoinGroupForm({ initialCode = "", onJoined }: { initialCode?: string; onJoined?(): void }) {
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      // Sin red la acción no responde: rechaza.
      const r = await joinGroupAction(code).catch(() => null);
      // El error va debajo del campo, no en un cartel aparte.
      if (!r?.ok) {
        setError(r?.error ?? "No pudimos sumarte al grupo. Probá de nuevo.");
        return;
      }
      toastResult(r);
      const href = `/group/${r.data.groupId}`;
      if (onJoined) {
        closeSheetThen(() => {
          router.push(href);
          router.refresh();
        });
      } else leaveTo(href);
    });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4">
      <Field label="Código" htmlFor="join-group-code" error={error} hint="Te lo pasa alguien del grupo. Da igual mayúsculas o minúsculas.">
        <Input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.slice(0, 16));
            setError(null);
          }}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="ABCD2345"
        />
      </Field>
      <Button type="submit" size="lg" fullWidth pending={pending} disabled={code.trim().length === 0}>
        Unirme
      </Button>
    </form>
  );
}

/** Botón y hoja para entrar a un grupo con un código. */
export function JoinGroupButton({ label = "Tengo un código", variant = "secondary" }: { label?: string; variant?: ButtonProps["variant"] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} className="px-2" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Tengo un código">
        {open && <JoinGroupForm onJoined={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
