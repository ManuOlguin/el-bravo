import type { Prisma } from "@prisma/client";
import { cleanCustomCategoryName } from "@/src/schemas/workout";
import { OTHER_CATEGORY_SLUG } from "./category-label";

export const CUSTOM_NAME_REQUIRED = "Escribí qué hiciste.";

export class CustomNameRequiredError extends Error {
  constructor() {
    super(CUSTOM_NAME_REQUIRED);
    this.name = "CustomNameRequiredError";
  }
}

/** Nombre a guardar: obligatorio con "Otra", `null` con el resto. */
export async function resolveCustomCategoryName(
  tx: Prisma.TransactionClient,
  categoryId: string,
  name?: string | null
): Promise<string | null> {
  const category = await tx.activityCategory.findUnique({ where: { id: categoryId }, select: { slug: true } });
  if (category?.slug !== OTHER_CATEGORY_SLUG) return null; // si no existe, la clave foránea lo rechaza
  const clean = cleanCustomCategoryName(name ?? "");
  if (!clean) throw new CustomNameRequiredError();
  return clean;
}
