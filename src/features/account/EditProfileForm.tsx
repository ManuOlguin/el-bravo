"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Avatar, Button, Field, Input, PageHeader, Sheet, Textarea, toast } from "@/src/components/ui";
import { PhotoUploader } from "@/src/features/media";
import { useBack, useLeaveGuard, useLeaveTo } from "@/src/lib/nav/back";
import { toWho } from "@/src/lib/person";
import { updateProfileAction } from "@/src/server/actions/account";
import type { GoalState } from "@/src/server/stats/goal";
import { focusFirst } from "./focus";
import { GoalNote, GoalPicker } from "./GoalPicker";
import { TimezoneSheet } from "./TimezoneSheet";
import { zoneCity, zoneOffset, zoneOrigin } from "./timezones";

const nothing = () => () => undefined;

export type EditProfileValues = {
  id: string;
  name: string | null;
  email: string;
  bio: string | null;
  photoUrl: string | null;
  weeklyGoal: number;
  timezone: string;
};

/** Editar perfil. Con cambios, la flecha y el atrás del teléfono preguntan antes de perderlos. */
export function EditProfileForm({ initial, goal, timezoneSource, otherTimezones }: { initial: EditProfileValues; goal: GoalState; timezoneSource: string | null; otherTimezones: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});

  const [name, setName] = useState(initial.name ?? "");
  const [bio, setBio] = useState(initial.bio ?? "");
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl ?? "");
  /** La subida se guarda sola: no cuenta como cambio. Quitarla sí. */
  const [savedPhoto, setSavedPhoto] = useState(initial.photoUrl ?? "");
  const [weeklyGoal, setWeeklyGoal] = useState(initial.weeklyGoal);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [zoneOpen, setZoneOpen] = useState(false);
  // En el servidor no: la diferencia horaria puede salir distinta que en el teléfono.
  const offset = useSyncExternalStore(
    nothing,
    () => zoneOffset(timezone, new Date()),
    () => null
  );

  const origin = zoneOrigin(timezoneSource, timezone !== initial.timezone);

  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  const leaveTo = useLeaveTo();
  const back = useBack("/settings");
  const dirty =
    name !== (initial.name ?? "") || bio !== (initial.bio ?? "") || photoUrl !== savedPhoto || weeklyGoal !== initial.weeklyGoal || timezone !== initial.timezone;
  useLeaveGuard(dirty, () => setAsking(true));

  const err = (k: string) => errors[k]?.[0];
  const fail = (next: Record<string, string[] | undefined>) => {
    setErrors(next);
    focusFirst(["name", "bio"], next);
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return fail({ name: ["Poné cómo te llamás."] });
    startTransition(async () => {
      try {
        const result = await updateProfileAction({ name, bio: bio || null, weeklyGoal, timezone, photoUrl: photoUrl || null });
        if (!result.ok) {
          fail(result.fieldErrors ?? {});
          toast.error(result.error);
          return;
        }
        toast.success("Guardaste tu perfil");
        leaveTo("/settings");
      } catch {
        toast.error("No pudimos conectarnos. Probá de nuevo.");
      }
    });
  }

  return (
    <>
      <PageHeader title="Editar perfil" detail={dirty ? "Sin guardar" : undefined} parent="/settings" />
      <form ref={form} id="profile-form" onSubmit={onSubmit} className="grid grid-cols-1 gap-5" noValidate>
        <p className="px-1 text-ui-sm text-fg-muted">Así te ven los demás.</p>
        <div className="flex flex-wrap items-center gap-4">
          <span aria-hidden>
            <Avatar who={toWho({ id: initial.id, name: name.trim() || initial.name, photoUrl: photoUrl || null }, initial.id)} size="xl" />
          </span>
          <div className="min-w-[min(9rem,100%)] flex-1">
            <PhotoUploader
              target={{ kind: "avatar" }}
              label={photoUrl ? "Cambiar foto" : "Subir una foto"}
              onUploaded={(media) => {
                setPhotoUrl(media.url);
                setSavedPhoto(media.url);
                router.refresh();
              }}
            />
            {photoUrl ? (
              <div className="mt-1">
                <Button variant="plain" size="sm" aria-describedby="photo-hint" onClick={() => setPhotoUrl("")}>
                  Quitar foto
                </Button>
                <p id="photo-hint" className="px-3.5 text-ui-xs text-fg-muted">
                  Vuelven tus iniciales
                </p>
              </div>
            ) : null}
            {err("photoUrl") ? (
              <p role="alert" className="mt-1 text-ui-xs text-danger-text">
                {err("photoUrl")}
              </p>
            ) : null}
          </div>
        </div>

        <Field label="Nombre" htmlFor="name" error={err("name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
        </Field>

        <Field label="Algo sobre vos" htmlFor="bio" hint="Si querés. Hasta 280 caracteres." error={err("bio")}>
          <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} rows={2} />
        </Field>

        <fieldset aria-describedby="goal-hint">
          <legend className="text-ui-sm font-semibold">Objetivo semanal</legend>
          <p id="goal-hint" className="mb-2.5 text-ui-xs text-fg-muted">
            Días por semana que querés entrenar.
          </p>
          <GoalPicker value={weeklyGoal} onChange={setWeeklyGoal} />
          <GoalNote value={weeklyGoal} goal={goal} />
          {err("weeklyGoal") ? (
            <p role="alert" className="mt-1.5 text-ui-xs text-danger-text">
              {err("weeklyGoal")}
            </p>
          ) : null}
        </fieldset>

        <div className="px-1">
          <p className="text-ui-sm font-semibold break-words">Entrás con {initial.email}</p>
          <p className="text-ui-xs text-fg-muted">El email no se puede cambiar por ahora.</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3.5 border-t border-surface-3 pt-2">
            <div className="min-w-[min(8rem,100%)] flex-1">
              <p className="text-ui-sm font-semibold">Zona horaria</p>
              <p className="text-ui-xs text-fg-muted">
                {zoneCity(timezone)}
                {offset ? ` (${offset})` : null}
                {origin ? ` · ${origin}` : null}
              </p>
            </div>
            <Button variant="plain" size="sm" className="-mr-3.5" aria-label="Cambiar la zona horaria" aria-haspopup="dialog" onClick={() => setZoneOpen(true)}>
              Cambiar
            </Button>
          </div>
          {err("timezone") ? (
            <p role="alert" className="text-ui-xs text-danger-text">
              {err("timezone")}
            </p>
          ) : null}
        </div>
      </form>

      <BottomSlot slot="save">
        <Button type="submit" form="profile-form" size="lg" fullWidth pending={pending}>
          Guardar
        </Button>
      </BottomSlot>

      <TimezoneSheet open={zoneOpen} onClose={() => setZoneOpen(false)} value={timezone} others={otherTimezones} onPick={setTimezone} />

      <Sheet open={asking} onClose={() => setAsking(false)} title="¿Guardás los cambios de tu perfil?">
        <div className="grid gap-2">
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              // Se cierra antes: si falta algo, el error tiene que verse.
              setAsking(false);
              form.current?.requestSubmit();
            }}
          >
            Guardar y salir
          </Button>
          <Button variant="secondary" size="lg" fullWidth onClick={() => setAsking(false)}>
            Seguir editando
          </Button>
          <Button variant="plain" fullWidth className="mt-4 text-danger" onClick={back}>
            Salir sin guardar
          </Button>
        </div>
      </Sheet>
    </>
  );
}
