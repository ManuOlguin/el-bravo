"use client";
import { Sheet, SheetOption } from "@/src/components/ui";
import { EQUIPMENT_LABEL, type Equipment } from "./types";

export const EQUIPMENT_FILTERS: Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "cardio"];

/** Filtrar el selector por equipamiento. */
export function EquipmentSheet({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean;
  onClose(): void;
  value: Equipment | undefined;
  onChange(value: Equipment | undefined): void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Equipamiento">
      <div className="-mx-3">
        {[undefined, ...EQUIPMENT_FILTERS].map((e) => (
          <SheetOption
            key={e ?? "all"}
            selected={value === e}
            onClick={() => {
              onChange(e);
              onClose();
            }}
          >
            {e ? EQUIPMENT_LABEL[e] : "Todos"}
          </SheetOption>
        ))}
      </div>
    </Sheet>
  );
}
