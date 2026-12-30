import { describe, expect, it } from "vitest";
import { categoryLabel } from "./category-label";

const other = { slug: "other", name: "Otra" };

describe("categoryLabel", () => {
  it("con Otra manda el nombre escrito", () => expect(categoryLabel({ activityCategory: other, customCategoryName: " Pádel " })).toBe("Pádel"));
  it("Otra sin nombre dice Otra", () => {
    expect(categoryLabel({ activityCategory: other, customCategoryName: null })).toBe("Otra");
    expect(categoryLabel({ activityCategory: other, customCategoryName: "  " })).toBe("Otra");
    expect(categoryLabel({ activityCategory: other })).toBe("Otra");
  });
  it("las demás ignoran un nombre que haya quedado guardado", () =>
    expect(categoryLabel({ activityCategory: { slug: "football", name: "Fútbol" }, customCategoryName: "Pádel" })).toBe("Fútbol"));
});
