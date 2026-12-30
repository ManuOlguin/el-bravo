import { OTHER_CATEGORY_SLUG } from "@/src/server/activities/category-label";
import type { CategoryOption } from "./types";

const MAX_TILES = 9;

/** Qué va en la grilla y qué en "Más actividades". "Otra" siempre está a la vista, última. */
export function splitTiles(categories: CategoryOption[], value: string | null): { tiles: CategoryOption[]; more: CategoryOption[] } {
  const other = categories.filter((c) => c.slug === OTHER_CATEGORY_SLUG);
  const rest = categories.filter((c) => c.slug !== OTHER_CATEGORY_SLUG);
  let tiles = rest.slice(0, MAX_TILES - other.length);
  const chosen = rest.find((c) => c.id === value);
  if (chosen && !tiles.includes(chosen)) tiles = [chosen, ...tiles.slice(0, -1)];
  return { tiles: [...tiles, ...other], more: rest.filter((c) => !tiles.includes(c)) };
}
