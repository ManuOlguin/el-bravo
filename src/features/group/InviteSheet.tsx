"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, ConfirmDanger, Sheet, Spinner, toast, toastResult } from "@/src/components/ui";
import { InviteFriendsList } from "@/src/features/social/InviteFriendsSheet";
import { formatDateTime } from "@/src/lib/time";
import { getInviteCodeAction, regenerateInviteCodeAction } from "@/src/server/actions/groups";
import { orOffline } from "./offline";

type Props = { open: boolean; onClose(): void; groupId: string; groupName: string; memberIds: string[]; /** Solo un admin puede cambiar el código. */ isAdmin: boolean };

/** Invitar, todo junto: compartir el link, el código a la vista y tus amigos de la app. Para quien puede invitar (`canInvite`). */
export function InviteSheet({ open, onClose, ...props }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Invitar">
      {/* Se monta al abrir: pide el código vigente cada vez. */}
      {open ? <Body {...props} onClose={onClose} /> : null}
    </Sheet>
  );
}

/** Link que se comparte: abre /groups/join con el código cargado. */
const inviteLink = (code: string) => `${window.location.origin}/groups/join?code=${encodeURIComponent(code)}`;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error("No pudimos copiar. Copialo a mano.");
    return false;
  }
}

function Body({ groupId, groupName, memberIds, isAdmin, onClose }: Omit<Props, "open">) {
  const [invite, setInvite] = useState<{ code: string; expiresAt: Date } | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [regenerating, start] = useTransition();

  useEffect(() => {
    let alive = true;
    void orOffline(getInviteCodeAction(groupId)).then((r) => {
      if (!alive) return;
      if (r.ok) setInvite({ code: r.data.code, expiresAt: new Date(r.data.expiresAt) });
      else toast.error(r.error);
    });
    return () => {
      alive = false;
    };
  }, [groupId]);

  async function share() {
    if (!invite) return;
    const url = inviteLink(invite.code);
    const text = `Sumate a "${groupName}" en El Bravo. Código: ${invite.code}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "El Bravo", text, url });
        return;
      } catch (e) {
        if ((e as { name?: string })?.name === "AbortError") return; // cerró el menú
      }
    }
    if (await copyText(`${text}\n${url}`)) toast.success("Copiamos la invitación. Pegala donde quieras.");
  }

  async function copyCode() {
    if (!invite || !(await copyText(invite.code))) return;
    setCopied(true);
    toast.success("Código copiado");
  }

  const regenerate = () =>
    start(async () => {
      const r = await orOffline(regenerateInviteCodeAction(groupId));
      if (!toastResult(r) || !r.ok) return;
      setInvite({ code: r.data.code, expiresAt: new Date(r.data.expiresAt) });
      setCopied(false);
      setAsking(false);
    });

  return (
    <>
      <Button size="lg" icon="share" fullWidth disabled={!invite} onClick={share}>
        Compartir el link
      </Button>
      <div className="mt-3 rounded-2xl bg-well p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="min-w-[min(100%,9rem)] flex-1">
            <span className="block text-ui-xs text-fg-muted">Código del grupo</span>
            <b className="block min-h-7 font-number text-ui-lg tracking-[0.04em] break-all select-all" aria-live="polite">
              {invite ? invite.code : <Spinner size={18} />}
            </b>
          </p>
          <Button variant="secondary" size="sm" disabled={!invite} onClick={copyCode}>
            {copied ? "Copiado" : "Copiar"}
          </Button>
        </div>
        {invite ? (
          <p className="mt-1 text-ui-xs text-fg-muted">Vence {formatDateTime(invite.expiresAt, Intl.DateTimeFormat().resolvedOptions().timeZone)}</p>
        ) : null}
        {isAdmin ? (
          <Button variant="plain" size="sm" className="-mb-1.5 -ml-3.5" disabled={!invite} onClick={() => setAsking(true)}>
            Generar otro
          </Button>
        ) : null}
      </div>

      <h3 className="mt-4.5 mb-2 text-ui-sm font-bold">Tus amigos de la app</h3>
      <InviteFriendsList groupId={groupId} memberIds={memberIds} onDone={onClose} />

      <ConfirmDanger
        open={asking}
        onClose={() => setAsking(false)}
        title="¿Generar un código nuevo?"
        description="El código y el link de ahora dejan de funcionar. A los que ya están en el grupo no les cambia nada."
        confirmLabel="Generar nuevo"
        safeLabel="Dejar este"
        pending={regenerating}
        onConfirm={regenerate}
      />
    </>
  );
}
