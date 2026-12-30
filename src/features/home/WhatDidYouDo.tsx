import Link from "next/link";
import type { ReactNode } from "react";
import { Card, Icon } from "@/src/components/ui";
import { CategoryIcon } from "@/src/features/workout/CategoryIcon";
import { LOG_WORKOUT_HREF } from "./QuickStart";

/** La misma baldosa de "¿Qué hiciste?" en Registrar (`CategoryPicker`), pero es un link. */
function Tile({ href, icon, children }: { href: string; icon: ReactNode; children: string }) {
  return (
    <Link
      href={href}
      className="key flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-1 bg-fg/10 px-0.5 py-2 text-ui-xs font-semibold [--key-edge:color-mix(in_srgb,var(--color-scrim)_45%,transparent)]"
    >
      <span className="text-green">{icon}</span>
      <span className="w-full text-center leading-tight hyphens-auto [overflow-wrap:anywhere]">{children}</span>
    </Link>
  );
}

/** Para quien entrena, no tiene rutinas y lo que más hace no usa ejercicios. */
export function WhatDidYouDo({ categories }: { categories: { id: string; name: string; slug: string }[] }) {
  return (
    <div>
      <Card as="section" label="¿Qué hiciste?" tone="green" title="¿Qué hiciste?">
        <div className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.75rem),1fr))] gap-2">
          {categories.map((c) => (
            <Tile key={c.id} href={`${LOG_WORKOUT_HREF}?category=${c.id}`} icon={<CategoryIcon slug={c.slug} />}>
              {c.name}
            </Tile>
          ))}
          <Tile href={LOG_WORKOUT_HREF} icon={<Icon name="plus" size={36} />}>
            Más actividades
          </Tile>
        </div>
      </Card>
      <div className="flex justify-center">
        <Link href="/routines/new" className="inline-flex min-h-11 items-center px-2 text-ui-sm font-semibold text-fg-muted">
          Hacer una rutina de gimnasio
        </Link>
      </div>
    </div>
  );
}
