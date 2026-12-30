import { expect, it } from "vitest";
import { categoryIcon } from "./category-icons";

it("cada actividad tiene su ícono", () => {
  const groups = {
    "sport-strength": ["strength", "calisthenics", "crossfit"],
    "sport-running": ["running", "trail_running"],
    "sport-cycling": ["cycling", "indoor_cycling"],
    "sport-yoga": ["yoga_pilates"],
    "sport-swimming": ["swimming", "water_sports"],
    "sport-walking": ["walking_trekking"],
    "sport-football": ["football"],
    "sport-rowing": ["rowing"],
    "sport-other": ["other"],
  };
  for (const [icon, slugs] of Object.entries(groups)) for (const slug of slugs) expect(categoryIcon(slug)).toBe(icon);
});

it("una sin dibujo propio, o que no conocemos, usa el genérico", () => {
  for (const slug of ["hiit_functional", "climbing", "nueva", "", null, undefined]) expect(categoryIcon(slug)).toBe("sport-generic");
});
