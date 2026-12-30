"use client";
import { Sheet, SheetOption } from "@/src/components/ui";
import { KIND_HINT, KIND_LABEL, KIND_LETTER, KIND_ORDER } from "./format";
import type { SetKind } from "./state";

/** Qué tipo de serie es, dicho con palabras, y sacar la serie. */
export function SetKindSheet({
  open,
  title,
  value,
  onPick,
  onRemove,
  onClose,
}: {
  open: boolean;
  title: string;
  value: SetKind;
  onPick(k: SetKind): void;
  onRemove(): void;
  onClose(): void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="-mx-2 grid gap-1">
        {KIND_ORDER.map((k) => (
          <SheetOption
            key={k}
            detail={KIND_HINT[k]}
            selected={k === value}
            onClick={() => {
              onPick(k);
              onClose();
            }}
          >
            {k === "normal" ? KIND_LABEL[k] : `${KIND_LABEL[k]} (${KIND_LETTER[k]})`}
          </SheetOption>
        ))}
        <div className="mt-3 border-t border-fg/10 pt-1">
          <SheetOption
            danger
            onClick={() => {
              onClose();
              onRemove();
            }}
          >
            Quitar esta serie
          </SheetOption>
        </div>
      </div>
    </Sheet>
  );
}
