"use client";
import { useState } from "react";
import { IconButton } from "./Button";
import type { IconName } from "./Icon";
import { Sheet } from "./Sheet";
import { SheetOption } from "./SheetOption";

export type ActionMenuItem = {
  id: string;
  label: string;
  detail?: string;
  icon?: IconName;
  danger?: boolean;
  disabled?: boolean;
} & ({ href: string; onSelect?: undefined } | { href?: undefined; onSelect(): void });

/** Lo que borra va siempre al final: ahí el botón seguro de `ConfirmDanger` queda justo bajo el dedo. */
export function orderItems(items: ActionMenuItem[]): ActionMenuItem[] {
  return [...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)];
}

/** Los tres puntos y su hoja de acciones. */
export function ActionMenu({
  label,
  title,
  items,
  disabled,
  className,
}: {
  /** Nombre del botón: "Opciones de Empuje A". */
  label: string;
  /** Título de la hoja. */
  title: string;
  items: ActionMenuItem[];
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        label={label}
        icon="more"
        aria-haspopup="dialog"
        disabled={disabled}
        className={className}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="-mx-2 flex flex-col gap-1">
          {orderItems(items).map((item) => (
            <SheetOption
              key={item.id}
              detail={item.detail}
              icon={item.icon}
              danger={item.danger}
              disabled={item.disabled}
              href={item.href}
              onClick={() => {
                setOpen(false);
                item.onSelect?.();
              }}
            >
              {item.label}
            </SheetOption>
          ))}
        </div>
      </Sheet>
    </>
  );
}
