"use client";

import { useState, useSyncExternalStore } from "react";
import { Avatar, Card, Icon, LinkButton, ListRow, type Who } from "@/src/components/ui";
import { CHANGELOG_SEEN_KEY, CHANGELOG_VERSION } from "@/src/features/home/changelog";
import type { GoalState } from "@/src/server/stats/goal";
import { ChangelogSheet } from "./ChangelogSheet";
import { goalRowDetail } from "./goal-text";
import { GoalSheet } from "./GoalSheet";
import { InstallSheet } from "./InstallSheet";
import { LogoutSheet } from "./LogoutSheet";

function readSeen() {
  try {
    return window.localStorage.getItem(CHANGELOG_SEEN_KEY) === CHANGELOG_VERSION;
  } catch {
    return true;
  }
}
const nothing = () => () => undefined;
const readInstalled = () => window.matchMedia("(display-mode: standalone)").matches;
const isIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

type Open = "goal" | "install" | "changelog" | "logout" | null;

/** El menú de Ajustes: tu perfil, tu entrenamiento, la app y tu cuenta. */
export function SettingsMenu({ who, email, goal, admin }: { who: Who; email: string; goal: GoalState; admin: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const [seenNow, setSeenNow] = useState(false);
  const seen = useSyncExternalStore(nothing, readSeen, () => true) || seenNow;
  const installed = useSyncExternalStore(nothing, readInstalled, () => false);
  const iphone = useSyncExternalStore(nothing, isIphone, () => false);
  const close = () => setOpen(null);

  function showChangelog() {
    setOpen("changelog");
    setSeenNow(true);
    try {
      window.localStorage.setItem(CHANGELOG_SEEN_KEY, CHANGELOG_VERSION);
    } catch {
      // sin storage: vuelve a marcarse como nuevo
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <Card tone="pink" href="/settings/profile">
        <span className="flex flex-wrap items-center gap-3.5">
          <span aria-hidden>
            <Avatar who={who} size="lg" />
          </span>
          <span className="min-w-[min(7rem,100%)] flex-1">
            <span className="block font-title text-ui-md break-words">{who.name}</span>
            <span className="block text-ui-sm text-on-tone">Editar perfil</span>
          </span>
          <Icon name="chevron-right" size={20} className="shrink-0 text-on-tone" />
        </span>
      </Card>

      <Card as="section" title="Tu entrenamiento">
        <ul className="mt-1.5 grid gap-2">
          <ListRow className="px-0" title="Objetivo semanal" detail={goalRowDetail(goal)} onClick={() => setOpen("goal")} />
          <ListRow className="px-0" title="Notificaciones" detail="Teléfono y mail" href="/settings/notifications" />
        </ul>
      </Card>

      <Card as="section" title="La app">
        <ul className="mt-1.5 grid gap-2">
          {installed ? null : <ListRow className="px-0" title="Instalar en el teléfono" detail="Así te llegan las notificaciones" onClick={() => setOpen("install")} />}
          <ListRow
            className="px-0"
            title="Novedades"
            detail="Qué hay de nuevo"
            onClick={showChangelog}
            trailing={
              seen ? null : (
                <span className="size-3 shrink-0 rounded-full bg-primary">
                  <span className="sr-only">Hay algo nuevo</span>
                </span>
              )
            }
          />
          <ListRow className="px-0" title="Ayuda" detail="Cómo funciona y contar un problema" href="/help" />
        </ul>
      </Card>

      <Card as="section" title="Tu cuenta">
        <ul className="mt-1.5 grid gap-2">
          <ListRow className="px-0" title="Cambiar contraseña" detail={<span className="line-clamp-1 break-all">Entrás con {email}</span>} href="/settings/password" />
          <ListRow className="px-0" title="Cerrar sesión" onClick={() => setOpen("logout")} />
          <ListRow className="px-0" title="Borrar mi cuenta" href="/settings/delete-account" />
        </ul>
      </Card>

      {admin ? (
        <Card as="section" title="Administrás la app">
          <ul className="mt-1.5 grid gap-2">
            <ListRow className="px-0" title="Reportes" detail="Lo que cuenta la gente" href="/admin/reports" />
            <ListRow className="px-0" title="Curaduría de ejercicios" detail="Los que carga la gente" href="/admin/ejercicios" />
          </ul>
        </Card>
      ) : null}

      <LinkButton variant="plain" size="sm" href="/licenses" className="justify-self-center">
        Licencias
      </LinkButton>

      <GoalSheet open={open === "goal"} onClose={close} goal={goal} />
      <InstallSheet open={open === "install"} onClose={close} phone={iphone ? "iphone" : "android"} />
      <ChangelogSheet open={open === "changelog"} onClose={close} />
      <LogoutSheet open={open === "logout"} onClose={close} />
    </div>
  );
}
