"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PersonRow } from "@/src/components/game";
import { Button, IconButton, Sheet, SheetOption, toastResult } from "@/src/components/ui";
import { toWho } from "@/src/lib/person";
import { plural } from "@/src/lib/plural";
import { setMemberRoleAction } from "@/src/server/actions/groups";
import { canKick, canSetRole, canStepDown, isGroupOwner } from "@/src/server/groups/permissions";
import type { GroupDTO } from "@/src/server/groups/queries";
import { KickSheet } from "./KickSheet";
import { orOffline } from "./offline";
import { StepDownDialog } from "./StepDownDialog";

type Member = GroupDTO["members"][number];

const nameOf = (m: Member) => toWho({ id: m.userId, name: m.name }).name;

/** Quiénes están. Un admin tiene además las opciones de cada uno: esa hoja reemplaza a esta, y al cerrarla se vuelve acá. */
export function MembersSheet({
  open,
  onClose,
  group,
  viewerId,
  seasonActive,
  onLeave,
}: {
  open: boolean;
  onClose(): void;
  group: GroupDTO;
  viewerId: string;
  seasonActive: boolean;
  onLeave(): void;
}) {
  const [picked, setPicked] = useState<Member | null>(null);
  const [kicking, setKicking] = useState<Member | null>(null);
  const [steppingDown, setSteppingDown] = useState(false);
  /** Hay otra hoja en el lugar de esta. */
  const replaced = !!picked || !!kicking || steppingDown;
  const isAdmin = group.myRole === "admin";
  const detail = (m: Member) => (isGroupOwner(group, m.userId) ? "Dueño del grupo · admin" : m.role === "admin" ? "Admin" : undefined);
  return (
    <>
      <Sheet
        open={open && !replaced}
        // Al pasar a otra hoja esta también avisa que se cerró: ahí no hay que salir.
        onClose={() => !replaced && onClose()}
        title={plural(group.members.length, "miembro", "miembros")}
      >
        <ul className="grid grid-cols-1 gap-2">
          {group.members.map((m) => {
            const who = toWho({ id: m.userId, name: m.name, photoUrl: m.photoUrl }, viewerId);
            return (
              <PersonRow
                key={m.userId}
                who={who}
                detail={detail(m)}
                href={`/u/${m.userId}`}
                action={
                  isAdmin && !who.you ? (
                    <IconButton
                      icon="more"
                      label={`Opciones para ${who.name}`}
                      onClick={() => setPicked(m)}
                    />
                  ) : undefined
                }
              />
            );
          })}
        </ul>
        {canStepDown(group, viewerId) ? (
          <Button variant="plain" fullWidth className="mt-4 -mb-2" onClick={() => setSteppingDown(true)}>
            Dejar de ser admin
          </Button>
        ) : null}
        <Button
          variant="plain"
          fullWidth
          className="mt-4 text-danger"
          onClick={() => {
            onClose();
            onLeave();
          }}
        >
          Salir del grupo
        </Button>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? nameOf(picked) : undefined}>
        {picked ? (
          <MemberOptions
            group={group}
            viewerId={viewerId}
            member={picked}
            onDone={() => setPicked(null)}
            onKick={() => {
              setPicked(null);
              setKicking(picked);
            }}
          />
        ) : null}
      </Sheet>
      {kicking ? (
        <KickSheet key={kicking.userId} groupId={group.id} member={{ userId: kicking.userId, name: nameOf(kicking) }} seasonActive={seasonActive} open onClose={() => setKicking(null)} />
      ) : null}
      <StepDownDialog open={steppingDown} onClose={() => setSteppingDown(false)} groupId={group.id} viewerId={viewerId} />
    </>
  );
}

/** Solo lo que el servidor va a aceptar; si no se puede nada, por qué. */
function MemberOptions({ group, viewerId, member, onDone, onKick }: { group: GroupDTO; viewerId: string; member: Member; onDone(): void; onKick(): void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const me = { userId: viewerId, role: group.myRole };
  const newRole = member.role === "admin" ? "member" : "admin";
  const owner = group.members.find((m) => isGroupOwner(group, m.userId));

  if (isGroupOwner(group, member.userId)) return <p className="text-ui-sm text-fg-muted">El grupo es de {nameOf(member)}: no se le puede sacar.</p>;
  if (!canKick(group, me, member)) {
    return <p className="text-ui-sm text-fg-muted">Administra el grupo. Solo {owner ? nameOf(owner) : "el dueño"} puede sacar a un admin.</p>;
  }
  return (
    <div className="-mx-3 grid grid-cols-1 gap-1">
      {canSetRole(group, me, member, newRole) ? (
        <SheetOption
          disabled={pending}
          onClick={() =>
            start(async () => {
              if (!toastResult(await orOffline(setMemberRoleAction(group.id, member.userId, newRole)))) return;
              onDone();
              router.refresh();
            })
          }
        >
          {newRole === "member" ? "Quitar admin" : "Hacer admin"}
        </SheetOption>
      ) : null}
      <SheetOption danger disabled={pending} onClick={onKick}>
        Expulsar del grupo
      </SheetOption>
    </div>
  );
}
