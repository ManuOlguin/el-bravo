import { describe, expect, it, vi } from "vitest";
import { createBottomSlots } from "./bottom-slots";

describe("createBottomSlots", () => {
  it("guarda cada cosa en su lugar y la saca", () => {
    const s = createBottomSlots();
    s.set("live", "a", "Entrenando");
    s.set("save", "b", "Guardar");
    expect(s.getSlots()).toEqual({ live: "Entrenando", save: "Guardar" });
    s.remove("live", "a");
    expect(s.getSlots()).toEqual({ live: null, save: "Guardar" });
  });

  it("si la pantalla nueva entra antes de que salga la vieja, queda la nueva", () => {
    const s = createBottomSlots();
    s.set("save", "vieja", "Guardar rutina");
    s.set("save", "nueva", "Guardar entrenamiento");
    s.remove("save", "vieja");
    expect(s.getSlots().save).toBe("Guardar entrenamiento");
  });

  it("devuelve el mismo objeto si nada cambió (lo exige useSyncExternalStore)", () => {
    const s = createBottomSlots();
    s.set("save", "a", "Guardar");
    expect(s.getSlots()).toBe(s.getSlots());
  });

  it("avisa cuando cambia el alto, y solo si cambia", () => {
    const s = createBottomSlots();
    const fn = vi.fn();
    s.subscribe(fn);
    s.setHeight(72);
    s.setHeight(72);
    expect(s.getHeight()).toBe(72);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("sigue siendo de tarea hasta que sale la última que lo pidió", () => {
    const s = createBottomSlots();
    const first = s.addTask("a");
    const second = s.addTask("b");
    first();
    expect(s.isTask()).toBe(true);
    second();
    expect(s.isTask()).toBe(false);
  });
});
