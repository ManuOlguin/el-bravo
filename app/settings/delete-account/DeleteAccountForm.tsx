"use client";

import { useState, useTransition } from "react";
import { StandingRow } from "@/src/components/game";
import { Button, Card, Field, InlineNotice, Input } from "@/src/components/ui";
import { focusFirst } from "@/src/features/account/focus";
import { deleteAccountAction } from "@/src/server/actions/account-delete";
import { DELETE_WORD, isDeleteWord } from "@/src/server/account/delete/confirm";

const listOf = new Intl.ListFormat("es-AR", { type: "conjunction" });

/** Ejemplo fijo: así queda la fila de una cuenta eliminada en una tabla de resultados. */
const EXAMPLE = {
  who: { id: "example", name: "Cuenta eliminada", initials: "", photoUrl: null },
  hasProfile: false,
  state: "active" as const,
  rank: 4,
  points: 288,
  weekDays: 0,
  weeksMet: [],
  totalDays: null,
};

export function DeleteAccountForm({ soloGroups }: { soloGroups: string[] }) {
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ready = password.length > 0 && isDeleteWord(word);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || pending) return;
    setPasswordError(null);
    setFormError(null);
    start(async () => {
      try {
        const result = await deleteAccountAction({ password, confirmation: word });
        if (result.ok) return; // la página se vuelve a dibujar sola con "Borraste tu cuenta"
        const onPassword = result.fieldErrors?.password?.[0] ?? null;
        setPasswordError(onPassword);
        if (onPassword) focusFirst(["delete-password"], { "delete-password": onPassword });
        else setFormError(result.error);
      } catch {
        setFormError("Se cortó la conexión. Recargá la pantalla para ver si tu cuenta llegó a borrarse.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3">
      <Card title="Se borra">
        <p className="mt-1.5 text-ui-sm">Tu perfil, tus rutinas, tus entrenamientos y tus fotos.</p>
        {soloGroups.length > 0 && (
          <p className="mt-2.5 text-ui-sm wrap-anywhere">
            Sos el único miembro de {listOf.format(soloGroups)}: también se {soloGroups.length > 1 ? "borran" : "borra"}, con todas sus temporadas.
          </p>
        )}
      </Card>
      <Card title="En las temporadas">
        <p className="mt-1.5 text-ui-sm">En las terminadas, tu lugar queda así:</p>
        <ol className="mt-2.5 rounded-card border border-surface-3">
          <StandingRow row={EXAMPLE} weeklyGoal={1} hideWeek />
        </ol>
        <p className="mt-2.5 text-ui-sm">En una en curso quedás al final, como quien se fue.</p>
      </Card>
      <p className="px-1 text-ui-sm font-semibold">No se puede deshacer.</p>
      <div className="grid grid-cols-1 gap-3 px-1">
        <Field label="Tu contraseña" htmlFor="delete-password" error={passwordError}>
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(null);
            }}
          />
        </Field>
        <Field label={`Para confirmar, escribí ${DELETE_WORD}`} htmlFor="delete-word">
          <Input autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={word} onChange={(e) => setWord(e.target.value)} />
        </Field>
      </div>
      {formError && <InlineNotice kind="danger">{formError}</InlineNotice>}
      <Button type="submit" variant="danger" size="lg" fullWidth disabled={!ready} pending={pending}>
        Borrar mi cuenta
      </Button>
    </form>
  );
}
