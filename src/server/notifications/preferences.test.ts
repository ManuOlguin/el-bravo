import { NotificationType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { CONFIGURABLE_TYPES, defaultPrefs, TYPE_LABELS } from "./preferences";

const NEW_TYPES = [
  "season_rules_changed", "season_closed_early", "group_owner_changed", "season_results_pending", "week_last_day", "season_days_left", "rival_close",
] as const;

describe("registro de tipos de notificación", () => {
  it("los siete nuevos se pueden configurar y tienen texto", () => {
    for (const type of NEW_TYPES) {
      expect(CONFIGURABLE_TYPES).toContain(type);
      expect(TYPE_LABELS[type].label).not.toBe("");
      expect(TYPE_LABELS[type].description).not.toBe("");
    }
  });
  it("por defecto llegan a la app y al teléfono, no por correo", () => {
    for (const type of NEW_TYPES) expect(defaultPrefs(type)).toEqual({ inApp: true, email: false, push: true });
  });
  it("todo tipo de la base es configurable, salvo los que tienen su propio lugar", () => {
    const missing = Object.values(NotificationType).filter((t) => !(CONFIGURABLE_TYPES as readonly string[]).includes(t));
    expect(missing).toEqual(["weekly_digest", "exercise_promoted"]);
  });
});
