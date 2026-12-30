/** Slug de "Otra": la única categoría que lleva un nombre escrito por la persona. */
export const OTHER_CATEGORY_SLUG = "other";

/** El nombre escrito si la categoría es "other"; si no, el de la categoría. */
export function categoryLabel(a: { activityCategory: { slug: string; name: string }; customCategoryName?: string | null }): string {
  const custom = a.activityCategory.slug === OTHER_CATEGORY_SLUG ? a.customCategoryName?.trim() : "";
  return custom || a.activityCategory.name;
}
