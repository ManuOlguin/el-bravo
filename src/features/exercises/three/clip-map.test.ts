import { expect, it } from "vitest";
import catalog from "@/prisma/seed/data/exercises.json";
import { CLIP_BY_SLUG, WITHOUT_CLIP } from "./clip-map";

it("cada ejercicio oficial tiene clip o está anotado como sin 3D", () => {
  const slugs = catalog.map((e) => e.slug).sort();
  expect([...Object.keys(CLIP_BY_SLUG), ...WITHOUT_CLIP].sort()).toEqual(slugs);
});
