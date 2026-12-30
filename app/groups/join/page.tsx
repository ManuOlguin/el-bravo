import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Logo } from "@/src/components/shell/Logo";
import { EmptyState, LinkButton, PageHeader } from "@/src/components/ui";
import { formatLocalDate } from "@/src/lib/time";
import { getSession, requirePageUser } from "@/src/server/auth/dal";
import { SESSION_COOKIE } from "@/src/server/auth/session";
import { memberGroupByCode, previewInviteToken } from "@/src/server/groups/membership";
import { limitedGroupPreview, type PublicGroupPreview } from "@/src/server/groups/public-preview";
import { clientIpFrom } from "@/src/server/http/client-ip";
import { InvitePreview } from "@/src/features/group/InvitePreview";
import { inviteProblem } from "@/src/features/group/invite-problem";
import { JoinGroupForm } from "@/src/features/group/JoinGroupSheet";
import { JoinByInviteButton } from "@/src/features/social/JoinByInviteButton";

export const metadata: Metadata = { title: "Invitación", robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Destino de las invitaciones:
 * - `?token=` invitación personal de un amigo: pide cuenta, y muestra quién te invitó y a qué grupo.
 * - `?code=` link compartido desde "Invitar": se ve sin cuenta (ver `PublicGroupPreview`).
 * - sin parámetros: formulario para pegar el código.
 * El GET nunca une a nadie: hay que confirmar con el botón.
 */
export default async function JoinGroupPage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; code?: string | string[] }> }) {
  const params = await searchParams;
  const token = one(params.token);
  const code = one(params.code).slice(0, 64);

  if (token) {
    const user = await requirePageUser();
    return (
      <WithAccount title="Invitación">
        <Invitation userId={user.id} token={token} />
      </WithAccount>
    );
  }
  if (!code) {
    await requirePageUser();
    return (
      <WithAccount title="Tengo un código">
        <JoinGroupForm />
      </WithAccount>
    );
  }
  const user = await getSession();
  const byCode = <InvitationByCode userId={user?.id ?? null} code={code} />;
  return user ? <WithAccount title="Invitación">{byCode}</WithAccount> : <WithoutAccount>{byCode}</WithoutAccount>;
}

function WithAccount({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title={title} parent="/groups" />
      <div className="grid grid-cols-1 gap-3">{children}</div>
    </div>
  );
}

/** Sin sesión no hay a dónde volver: el logotipo, como al ingresar. */
function WithoutAccount({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <p className="mb-3 flex justify-center">
        <Logo size={46} />
      </p>
      {children}
    </div>
  );
}

async function Invitation({ userId, token }: { userId: string; token: string }) {
  const invite = await previewInviteToken(userId, token);
  if (!invite.ok) return <Problem {...inviteProblem(invite.error)} account />;
  if (invite.alreadyMember) return <AlreadyIn groupId={invite.groupId} groupName={invite.groupName} />;
  return (
    <>
      <InvitePreview title={`${invite.inviterName} te invitó a ${invite.groupName}`} preview={invite.preview} headingLevel={2} />
      <JoinByInviteButton token={token} groupName={invite.groupName} />
      <WhatYouGet season={invite.preview.season} />
    </>
  );
}

async function InvitationByCode({ userId, code }: { userId: string | null; code: string }) {
  const r = await limitedGroupPreview(code, clientIpFrom(await headers()));
  const account = userId !== null;
  if (r.status === "limited") {
    return <Problem title="Demasiados intentos" text={r.minutes === 1 ? "Probá de nuevo en 1 minuto." : `Probá de nuevo en ${r.minutes} minutos.`} account={account} />;
  }
  if (r.status === "invalid") return <Problem {...inviteProblem("La invitación no es válida o ya venció.")} account={account} />;

  const { preview } = r;
  if (userId === null) {
    // Con una sesión que ya no vale, `proxy.ts` mandaría de /login a Inicio y se perdería la invitación.
    const expired = (await cookies()).has(SESSION_COOKIE) ? "&expired=1" : "";
    const next = `?next=${encodeURIComponent(`/groups/join?code=${encodeURIComponent(code)}`)}${expired}`;
    return (
      <>
        <InvitePreview title={`Te invitaron a ${preview.name}`} preview={preview} headingLevel={1} />
        <LinkButton href={`/register${next}`} size="lg" fullWidth>
          Crear mi cuenta
        </LinkButton>
        <LinkButton href={`/login${next}`} variant="secondary" size="lg" fullWidth>
          Ingresar
        </LinkButton>
      </>
    );
  }
  const groupId = await memberGroupByCode(userId, code);
  if (groupId) return <AlreadyIn groupId={groupId} groupName={preview.name} />;
  return (
    <>
      <InvitePreview title={`Te invitaron a ${preview.name}`} preview={preview} headingLevel={2} />
      <JoinByInviteButton code={code} groupName={preview.name} />
      <WhatYouGet season={preview.season} />
    </>
  );
}

function WhatYouGet({ season }: { season: PublicGroupPreview["season"] }) {
  if (!season) return null;
  return (
    <p className="px-4 text-center text-ui-sm text-balance wrap-anywhere text-fg-muted">
      Entrás directo a {season.name}, con lo que hayas entrenado desde el {formatLocalDate(season.startDate)}.
    </p>
  );
}

function AlreadyIn({ groupId, groupName }: { groupId: string; groupName: string }) {
  return (
    <EmptyState
      tone="pink"
      pose="wave"
      as="h2"
      title={<span className="wrap-anywhere">Ya sos parte de {groupName}</span>}
      description="No hace falta que hagas nada."
      action={
        <LinkButton href={`/group/${groupId}`} replace size="lg" fullWidth>
          Ir al grupo
        </LinkButton>
      }
    />
  );
}

/** Una invitación que no sirve: qué pasó y por dónde seguir. */
function Problem({ title, text, account }: { title: string; text: string; account: boolean }) {
  return (
    <EmptyState
      tone="pink"
      pose="search"
      as={account ? "h2" : "h1"}
      title={title}
      description={text}
      action={
        <LinkButton href={account ? "/groups" : "/login"} replace size="lg" fullWidth>
          {account ? "Ir a mis grupos" : "Ingresar"}
        </LinkButton>
      }
    />
  );
}
