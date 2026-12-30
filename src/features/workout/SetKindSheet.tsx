"use client";
import { Sheet, SheetOption } from "@/src/components/ui";
import { KIND_HINT, KIND_LABEL, KIND_LETTER, KIND_ORDER } from "./format";
import { SetSheetBody } from "./SetSheetBody";
import type { SetKind } from "./state";

/** Sacar la serie, y qué tipo de serie es, dicho con palabras. */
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
      <SetSheetBody
        onRemove={() => {
          onClose();
          onRemove();
        }}
      >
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
      </SetSheetBody>
    </Sheet>
  );
}
