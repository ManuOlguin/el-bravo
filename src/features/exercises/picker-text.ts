import { plural } from "@/src/lib/plural";
import { EQUIPMENT_LABEL, GROUP_LABEL, type Equipment } from "./types";

export const addLabel = (count: number): string => `Agregar ${plural(count, "ejercicio", "ejercicios")}`;

export function rowDetail(e: { primaryGroupKey: string | null; equipment: Equipment; measureType: "reps" | "duration" }): string {
  return [e.primaryGroupKey && GROUP_LABEL[e.primaryGroupKey], EQUIPMENT_LABEL[e.equipment], e.measureType === "duration" && "por tiempo"]
    .filter(Boolean)
    .join(" · ");
}

export function pickedToast(names: string[], replaced?: string): string {
  if (replaced) return `Cambiaste ${replaced} por ${names[0]}`;
  return names.length === 1 ? `Agregaste ${names[0]}` : `Agregaste ${names.length} ejercicios`;
}
