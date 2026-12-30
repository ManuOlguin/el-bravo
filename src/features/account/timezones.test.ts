import { expect, it } from "vitest";
import { searchZones, zoneCity, zoneOffset, zoneOrigin } from "./timezones";

it("zoneCity", () => {
  expect(zoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
  expect(zoneCity("America/Mexico_City")).toBe("Ciudad de México");
  expect(zoneCity("America/La_Paz")).toBe("La Paz");
  expect(zoneCity("UTC")).toBe("UTC");
});

it("zoneOffset", () => {
  const at = new Date("2026-12-28T12:00:00Z");
  expect(zoneOffset("America/Argentina/Buenos_Aires", at)).toBe("GMT-3");
  expect(zoneOffset("Europe/Madrid", at)).toBe("GMT+1");
  expect(zoneOffset("UTC", at)).toBe("GMT+0");
});

it("searchZones busca sin acentos y no devuelve todo", () => {
  const zones = ["America/Lima", "America/Asuncion", "America/La_Paz"];
  expect(searchZones(zones, "asunción")).toEqual(["America/Asuncion"]);
  expect(searchZones(zones, "la p")).toEqual(["America/La_Paz"]);
  expect(searchZones(zones, " ")).toEqual([]);
});

it("zoneOrigin dice de dónde salió la zona, y nada si no se sabe", () => {
  expect(zoneOrigin("device", false)).toBe("la tomamos de tu teléfono al crear la cuenta");
  expect(zoneOrigin("manual", false)).toBe("la elegiste vos");
  expect(zoneOrigin("device", true)).toBe("la elegiste vos");
  expect(zoneOrigin(null, false)).toBeNull();
});
