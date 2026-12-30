"use client";

import { useState } from "react";
import { Button, Chip, Icon, IconButton, PageHeader } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { canInvite, isGroupOwner } from "@/src/server/groups/permissions";
import type { GroupDTO } from "@/src/server/groups/queries";
import { GroupMenu, type GroupMenuSeasons } from "./GroupMenu";
import { GroupPhoto } from "./GroupPhoto";
import { InviteSheet } from "./InviteSheet";
import { LeaveGroupDialog } from "./LeaveGroupDialog";
import { MembersSheet } from "./MembersSheet";

/** La cabecera del grupo: quién es, cuántos son, invitar (si puede) y, para un admin, las opciones. */
export function GroupTop({ group, viewerId, seasons }: { group: GroupDTO; viewerId: string; seasons: GroupMenuSeasons }) {
  const [sheet, setSheet] = useState<"members" | "invite" | "menu" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => setSheet(null);
  const isAdmin = group.myRole === "admin";
  const invites = canInvite(group, { userId: viewerId, role: group.myRole });
  return (
    <>
      <PageHeader
        title={group.name}
        parent="/groups"
        action={
          isAdmin ? (
            <>
              <IconButton icon="plus" label="Invitar" onClick={() => setSheet("invite")} />
              <IconButton icon="more" label="Opciones del grupo" onClick={() => setSheet("menu")} />
            </>
          ) : invites ? (
            <Button variant="secondary" size="sm" onClick={() => setSheet("invite")}>
              Invitar
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <GroupPhoto name={group.name} url={group.photoUrl} size={72} />
        <div className="min-w-[min(100%,10rem)] flex-1">
          {group.description ? <p className="mb-2 text-ui-sm break-words whitespace-pre-line text-fg-muted">{group.description}</p> : null}
          <Chip className="text-pink" onClick={() => setSheet("members")}>
            <Icon name="groups" size={18} />
            {plural(group.members.length, "miembro", "miembros")}
          </Chip>
        </div>
      </div>

      <MembersSheet open={sheet === "members"} onClose={close} group={group} viewerId={viewerId} seasonActive={seasons.active !== null} onLeave={() => setLeaving(true)} />
      <LeaveGroupDialog open={leaving} onClose={() => setLeaving(false)} group={group} viewerId={viewerId} seasonActive={seasons.active !== null} />
      {invites ? (
        <InviteSheet open={sheet === "invite"} onClose={close} groupId={group.id} groupName={group.name} memberIds={group.members.map((m) => m.userId)} isAdmin={isAdmin} />
      ) : null}
      {isAdmin ? <GroupMenu open={sheet === "menu"} onClose={close} groupId={group.id} seasons={seasons} isOwner={isGroupOwner(group, viewerId)} /> : null}
    </>
  );
}
