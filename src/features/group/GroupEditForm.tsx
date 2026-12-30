"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, ConfirmDanger, Field, Icon, Input, ListRow, Select, Sheet, SheetOption, Switch, Textarea, toast, toastResult } from "@/src/components/ui";
import { COMMON_TIMEZONES } from "@/src/features/account/timezones";
import { PhotoUploader } from "@/src/features/media";
import { useLeaveTo } from "@/src/lib/nav/back";
import { deleteGroupAction, updateGroupAction } from "@/src/server/actions/groups";
import { isGroupOwner } from "@/src/server/groups/permissions";
import type { GroupDTO } from "@/src/server/groups/queries";
import { GroupPhoto } from "./GroupPhoto";
import { orOffline } from "./offline";
import { TransferGroupSheet } from "./TransferGroupSheet";

type Values = { name: string; description: string | null; timezone: string; photoUrl: string | null; membersCanInvite: boolean };

const FORM_ID = "group-edit";
const zoneLabel = (tz: string) => COMMON_TIMEZONES.find((t) => t.value === tz)?.label ?? tz.replaceAll("_", " ");

/** Editar el grupo (solo admins): foto, nombre, descripción, zona horaria, quién invita y, para el dueño, pasarlo o borrarlo. La foto se guarda sola. */
export function GroupEditForm({ group, viewerId, initial, otherTimezones }: { group: GroupDTO; viewerId: string; initial: Values; otherTimezones: string[] }) {
  const groupId = group.id;
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? "");
  const [timezone, setTimezone] = useState(initial.timezone);
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl);
  const [membersCanInvite, setMembersCanInvite] = useState(initial.membersCanInvite);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [sheet, setSheet] = useState<"zone" | "transfer" | "delete" | null>(null);
  const [saving, startSave] = useTransition();
  const [removing, startRemove] = useTransition();
  const [deleting, startDelete] = useTransition();
  const close = () => setSheet(null);
  const isOwner = isGroupOwner(group, viewerId);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: "Ponele un nombre." });
      return;
    }
    startSave(async () => {
      const r = await orOffline(updateGroupAction(groupId, { name, description: description.trim() || null, timezone, photoUrl, membersCanInvite }));
      if (r.ok) {
        toastResult(r);
        leaveTo(`/group/${groupId}`);
        return;
      }
      const fields = { name: r.fieldErrors?.name?.[0], description: r.fieldErrors?.description?.[0], timezone: r.fieldErrors?.timezone?.[0] };
      setErrors(fields);
      if (!Object.values(fields).some(Boolean)) toast.error(r.error);
    });
  }

  function removePhoto() {
    startRemove(async () => {
      // Con los datos ya guardados: lo que se esté editando abajo no se guarda ni se pierde.
      const r = await orOffline(updateGroupAction(groupId, { ...initial, photoUrl: null }));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Sacamos la foto.");
      setPhotoUrl(null);
      router.refresh();
    });
  }

  function pickZone(tz: string) {
    setTimezone(tz);
    setErrors((x) => ({ ...x, timezone: undefined }));
    close();
  }

  return (
    <div className="grid grid-cols-1 gap-3.5">
      <div className="flex flex-wrap items-center gap-4">
        <GroupPhoto name={name || initial.name} url={photoUrl} size={88} />
        <div className="grid min-w-[min(100%,9rem)] flex-1 grid-cols-1 gap-1.5">
          <PhotoUploader
            target={{ kind: "group", groupId }}
            label={photoUrl ? "Cambiar foto" : "Subir foto"}
            className="[&>button]:w-full"
            onUploaded={(m) => {
              setPhotoUrl(m.url);
              router.refresh();
            }}
          />
          {photoUrl ? (
            <Button variant="plain" size="sm" pending={removing} onClick={removePhoto}>
              Quitar foto
            </Button>
          ) : null}
        </div>
      </div>

      <form id={FORM_ID} onSubmit={save} noValidate className="grid grid-cols-1 gap-3.5">
        <Field label="Nombre" htmlFor="group-name" error={errors.name}>
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            maxLength={80}
            autoComplete="off"
          />
        </Field>
        <Field label="Descripción" htmlFor="group-description" hint="Opcional." error={errors.description}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} />
        </Field>
      </form>

      <button type="button" onClick={() => setSheet("zone")} className="flex min-h-14 items-center gap-3 rounded-2xl text-left">
        <span className="min-w-0 flex-1">
          <b className="block text-ui-sm">Zona horaria</b>
          <span className="block text-ui-xs break-words text-fg-muted">{zoneLabel(timezone)}</span>
          {errors.timezone ? <span className="block text-ui-xs text-danger-text">{errors.timezone}</span> : null}
        </span>
        <span className="flex items-center text-ui-sm font-semibold text-fg-muted">
          Cambiar <Icon name="chevron-right" size={18} />
        </span>
      </button>

      <Switch
        label="Cualquier miembro puede invitar"
        description={membersCanInvite ? undefined : "Ahora solo invita quien administra."}
        checked={membersCanInvite}
        onChange={setMembersCanInvite}
      />

      {isOwner ? (
        <div className="mt-3 grid grid-cols-1 gap-2">
          {group.members.length > 1 ? (
            <ListRow
              as="div"
              title="Pasar el grupo a otra persona"
              detail="Seguís como admin."
              onClick={() => setSheet("transfer")}
              trailing={<Icon name="chevron-right" size={18} className="shrink-0 text-fg-muted" />}
              className="-mx-3 w-[calc(100%+1.5rem)]"
            />
          ) : null}
          <Button variant="plain" fullWidth className="text-danger" onClick={() => setSheet("delete")}>
            Borrar el grupo
          </Button>
        </div>
      ) : null}

      <BottomSlot slot="save">
        <Button type="submit" form={FORM_ID} size="lg" fullWidth pending={saving}>
          Guardar
        </Button>
      </BottomSlot>

      <Sheet open={sheet === "zone"} onClose={close} title="Zona horaria">
        <p className="text-ui-sm text-fg-muted">Define en qué día cae cada entrenamiento. Si la cambiás, se recalculan los puntos de las temporadas abiertas.</p>
        <div className="mt-2.5 grid grid-cols-1 gap-1">
          {(COMMON_TIMEZONES.some((t) => t.value === timezone) ? COMMON_TIMEZONES : [{ value: timezone, label: zoneLabel(timezone) }, ...COMMON_TIMEZONES]).map((t) => (
            <SheetOption key={t.value} selected={t.value === timezone} detail={t.value === initial.timezone ? "Es la de ahora" : undefined} onClick={() => pickZone(t.value)}>
              {t.label}
            </SheetOption>
          ))}
        </div>
        <Field label="Otra" htmlFor="group-other-timezone" className="mt-3">
          <Select value="" onChange={(e) => e.target.value && pickZone(e.target.value)}>
            <option value="">Elegir de la lista</option>
            {otherTimezones.map((tz) => (
              <option key={tz} value={tz}>
                {zoneLabel(tz)}
              </option>
            ))}
          </Select>
        </Field>
      </Sheet>
      {isOwner ? <TransferGroupSheet open={sheet === "transfer"} onClose={close} group={group} viewerId={viewerId} /> : null}
      <ConfirmDanger
        open={sheet === "delete"}
        onClose={close}
        title={`¿Borrar ${initial.name}?`}
        description="Se borran el grupo, sus temporadas y los rankings para todos. No se puede deshacer. Los entrenamientos de cada uno no se borran."
        confirmLabel="Borrar el grupo"
        safeLabel="No borrar"
        typeToConfirm={initial.name}
        pending={deleting}
        onConfirm={() =>
          startDelete(async () => {
            if (toastResult(await orOffline(deleteGroupAction(groupId, initial.name)))) leaveTo("/groups");
          })
        }
      />
    </div>
  );
}
