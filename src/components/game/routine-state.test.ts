import { expect, it } from "vitest";
import { routineAction } from "./routine-state";

it.each([
  ["next", "Empezar"],
  ["normal", "Empezar"],
  ["never", "Empezar"],
  ["in-progress", "Seguir"],
  ["done-today", "Repetir"],
] as const)("%s dice %s", (state, label) => expect(routineAction(state)).toBe(label));
