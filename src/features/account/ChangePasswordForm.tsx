"use client";

import { useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, LinkButton, toast } from "@/src/components/ui";
import { useLeaveTo } from "@/src/lib/nav/back";
import { changePasswordAction } from "@/src/server/actions/account";
import { PASSWORD_HINT, validatePasswordChange } from "./auth-validation";
import { focusFirst } from "./focus";
import { PasswordField } from "./PasswordField";

type Errors = { currentPassword?: string; newPassword?: string };

/** Cambiar la contraseña: la de ahora y la nueva, una sola vez cada una porque se pueden ver. */
export function ChangePasswordForm() {
  const leaveTo = useLeaveTo();
  const [pending, startTransition] = useTransition();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const fail = (next: Errors) => {
    setErrors(next);
    focusFirst(["currentPassword", "newPassword"], next);
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { current, next } = validatePasswordChange({ current: currentPassword, next: newPassword });
    if (current || next) return fail({ currentPassword: current, newPassword: next });
    startTransition(async () => {
      try {
        const result = await changePasswordAction({ currentPassword, newPassword });
        if (!result.ok) {
          const f = result.fieldErrors ?? {};
          if (f.currentPassword || f.newPassword) fail({ currentPassword: f.currentPassword?.[0], newPassword: f.newPassword?.[0] });
          else toast.error(result.error);
          return;
        }
        toast.success("Cambiaste tu contraseña. Cerramos tus otras sesiones.");
        leaveTo("/settings");
      } catch {
        toast.error("No pudimos conectarnos. Probá de nuevo.");
      }
    });
  }

  return (
    <>
      <form id="password-form" onSubmit={onSubmit} className="grid grid-cols-1 gap-5" noValidate>
        <PasswordField
          id="currentPassword"
          label="La de ahora"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(v) => {
            setCurrent(v);
            setErrors((x) => ({ ...x, currentPassword: undefined }));
          }}
          error={errors.currentPassword}
        />
        <PasswordField
          id="newPassword"
          label="La nueva"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          value={newPassword}
          onChange={(v) => {
            setNew(v);
            setErrors((x) => ({ ...x, newPassword: undefined }));
          }}
          error={errors.newPassword}
        />
        <p className="px-1 text-ui-sm text-fg-muted">Al cambiarla se cierra tu sesión en los demás aparatos.</p>
        <LinkButton variant="plain" size="sm" href="/forgot-password" className="justify-self-center">
          No me acuerdo la de ahora
        </LinkButton>
      </form>
      <BottomSlot slot="save">
        <Button type="submit" form="password-form" size="lg" fullWidth pending={pending}>
          Cambiar contraseña
        </Button>
      </BottomSlot>
    </>
  );
}
