"use client";

import { useState, useTransition } from "react";
import { Button, InlineNotice, LinkButton, toastResult } from "@/src/components/ui";
import { knownInviteProblem } from "@/src/features/group/invite-problem";
import { useLeaveTo } from "@/src/lib/nav/back";
import { joinGroupAction, joinGroupByInviteTokenAction } from "@/src/server/actions/groups";

type Props = { groupName: string } & ({ token: string; code?: undefined } | { code: string; token?: undefined });

/** Aceptar una invitación, personal (`token`) o por link (`code`). Si al aceptar ya no sirve, dice por qué en el lugar. */
export function JoinByInviteButton({ groupName, token, code }: Props) {
  const leaveTo = useLeaveTo();
  const [problem, setProblem] = useState<{ title: string; text: string } | null>(null);
  /** Un fallo pasajero: el botón queda para reintentar. */
  const [retry, setRetry] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (problem) {
    return (
      <>
        <InlineNotice kind="danger">
          <strong className="block">{problem.title}</strong>
          {problem.text}
        </InlineNotice>
        <LinkButton href="/groups" replace fullWidth>
          Ir a mis grupos
        </LinkButton>
      </>
    );
  }
  return (
    <>
      {retry ? <InlineNotice kind="danger">{retry}</InlineNotice> : null}
      <Button
        size="lg"
        fullWidth
        className="py-2"
        pending={pending}
        onClick={() =>
          startTransition(async () => {
            setRetry(null);
            // Sin red la acción no responde: rechaza.
            const r = await (token !== undefined ? joinGroupByInviteTokenAction(token) : joinGroupAction(code)).catch(() => null);
            if (!r?.ok) {
              const known = r ? knownInviteProblem(r.error) : null;
              if (known) setProblem(known);
              else setRetry(r?.error ?? "No pudimos sumarte al grupo. Probá de nuevo.");
              return;
            }
            toastResult(r);
            leaveTo(`/group/${r.data.groupId}`);
          })
        }
      >
        <span className="min-w-0 wrap-anywhere">Unirme a {groupName}</span>
      </Button>
    </>
  );
}
