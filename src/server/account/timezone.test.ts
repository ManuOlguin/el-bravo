import { describe, expect, it } from "vitest";
import { normalizeTimeZone } from "./timezone";

describe("normalizeTimeZone", () => {
  it("lleva los alias de Buenos Aires y UTC al nombre que usa la app", () => {
    expect(normalizeTimeZone("America/Buenos_Aires")).toBe("America/Argentina/Buenos_Aires");
    expect(normalizeTimeZone("America/Argentina/Buenos_Aires")).toBe("America/Argentina/Buenos_Aires");
    for (const utc of ["UTC", "Etc/UTC", "GMT"]) expect(normalizeTimeZone(utc)).toBe("UTC");
  });
  it("deja las demás como válidas", () => {
    expect(normalizeTimeZone("America/Montevideo")).toBe("America/Montevideo");
    expect(normalizeTimeZone(" Europe/Madrid ")).toBe("Europe/Madrid");
  });
  it("lo que no es una zona da null", () => {
    for (const bad of [undefined, null, "", "Marte/Olympus", "+03:00", 3, "a".repeat(200)]) expect(normalizeTimeZone(bad)).toBeNull();
  });
});
