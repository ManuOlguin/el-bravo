import { afterEach, describe, expect, it, vi } from "vitest";
import { isMonday, resolveWeekCut, WEEK_COUNTS_DAYS_FROM } from "./week-config";

const LOCAL = "mysql://root@127.0.0.1:3306/elbravo_w1";
const REMOTE = "mysql://prod.root:x@db.example.com:4000/elbravo";

describe("el corte de la semana", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("la constante es null hasta publicar; después, un lunes", () => {
    expect(WEEK_COUNTS_DAYS_FROM === null || isMonday(WEEK_COUNTS_DAYS_FROM)).toBe(true);
  });

  it("isMonday pide un lunes que exista, como AAAA-MM-DD", () => {
    expect(isMonday("2026-11-09")).toBe(true);
    for (const bad of ["", "2026-11-10", "9/11/2026", "2026-13-01", "2026-02-31", "2026-11-09 "]) expect(isMonday(bad)).toBe(false);
  });

  it("contra una base local, la variable lo reemplaza; vacía, vale la constante", () => {
    expect(resolveWeekCut("2026-11-09", "2026-11-02", LOCAL)).toBe("2026-11-02");
    expect(resolveWeekCut(null, " 2026-11-02 ", LOCAL)).toBe("2026-11-02");
    for (const empty of [undefined, "", " "]) expect(resolveWeekCut("2026-11-09", empty, LOCAL)).toBe("2026-11-09");
    expect(() => resolveWeekCut(null, "2026-11-10", LOCAL)).toThrow("tiene que ser un lunes");
  });

  it.each([REMOTE, "mysql://root@127.0.0.1:3307/elbravo_w1", "mysql://root@localhost/elbravo", undefined])(
    "contra %s manda la constante, y una variable distinta es un error",
    (url) => {
      expect(resolveWeekCut("2026-11-09", undefined, url)).toBe("2026-11-09");
      expect(resolveWeekCut("2026-11-09", "2026-11-09", url)).toBe("2026-11-09");
      expect(() => resolveWeekCut("2026-11-09", "2026-11-02", url)).toThrow("Sacá WEEK_COUNTS_DAYS_FROM del entorno");
      expect(() => resolveWeekCut(null, "2026-11-02", url)).toThrow("Sacá WEEK_COUNTS_DAYS_FROM del entorno");
    }
  );

  it("falla al cargar el módulo: el build no termina y la función no arranca", async () => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", REMOTE);
    vi.stubEnv("WEEK_COUNTS_DAYS_FROM", "2020-01-06");
    await expect(import("./week-config")).rejects.toThrow("Sacá WEEK_COUNTS_DAYS_FROM del entorno");
  });
});
