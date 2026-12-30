"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Field, Input, Textarea, toast, toastResult } from "@/src/components/ui";
import { closeSheetThen, useLeaveTo } from "@/src/lib/nav/back";
import { createGroupAction } from "@/src/server/actions/groups";

const FORM_ID = "group-create";

/** Crear un grupo. En la hoja de Grupos (`inSheet`) el botón va al pie; en `/groups/new`, en la pila de abajo. */
export function GroupCreateForm({ timezone, inSheet = false }: { timezone: string; inSheet?: boolean }) {
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: "Ponele un nombre." });
      return;
    }
    start(async () => {
      const r = await createGroupAction({ name, description: description.trim() || null, timezone, photoUrl: null });
      if (!r.ok) {
        const fields = { name: r.fieldErrors?.name?.[0], description: r.fieldErrors?.description?.[0] };
        setErrors(fields);
        if (!fields.name && !fields.description) toast.error(r.error);
        return;
      }
      toastResult(r);
      const href = `/group/${r.data.groupId}`;
      if (inSheet) {
        closeSheetThen(() => {
          router.push(href);
          // La lista a la que se vuelve ya trae el grupo nuevo.
          router.refresh();
        });
      } else leaveTo(href);
    });
  }

  const button = (
    <Button type="submit" form={FORM_ID} size="lg" fullWidth pending={pending}>
      Crear
    </Button>
  );
  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid grid-cols-1 gap-3">
      <Field label="Nombre del grupo" htmlFor="group-create-name" error={errors.name}>
        <Input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors((x) => ({ ...x, name: undefined }));
          }}
          maxLength={80}
          placeholder="Los Bravos del gym"
          autoComplete="off"
        />
      </Field>
      <Field label="Descripción" htmlFor="group-create-description" hint="Opcional." error={errors.description}>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={2} placeholder="¿Quiénes son? ¿Qué se juegan?" />
      </Field>
      {inSheet ? <div className="mt-1">{button}</div> : <BottomSlot slot="save">{button}</BottomSlot>}
    </form>
  );
}
