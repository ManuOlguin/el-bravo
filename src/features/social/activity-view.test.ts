import { describe, expect, it } from "vitest";
import { activityDetail, shortNames, trainedTodayPhrase } from "./activity-view";

const TZ = "America/Argentina/Buenos_Aires";
const NOW = new Date("2026-11-04T15:00:00Z"); // miércoles 4/11, 12:00

describe("nombres", () => {
  it("une hasta tres y después cuenta", () => {
    expect(shortNames([])).toBe("");
    expect(shortNames(["Flor"])).toBe("Flor");
    expect(shortNames(["Flor", "Maca"])).toBe("Flor y Maca");
    expect(shortNames(["Nacho", "Maca", "Lu"])).toBe("Nacho, Maca y Lu");
    expect(shortNames(["Flor", "Maca", "Lu", "Tomi"])).toBe("Flor, Maca y 2 más");
  });
  it("quién entrenó hoy", () => {
    expect(trainedTodayPhrase([])).toBeNull();
    expect(trainedTodayPhrase(["Flor"])).toBe("Flor ya entrenó hoy");
    expect(trainedTodayPhrase(["Flor", "Maca"])).toBe("Flor y Maca ya entrenaron hoy");
  });
});

describe("activityDetail", () => {
  const at = (iso: string) => activityDetail({ startedAt: new Date(iso), durationMinutes: 52 }, NOW, TZ);
  it("hoy, ayer y antes, en la zona de quien mira", () => {
    expect(at("2026-11-04T11:10:00Z")).toBe("52 min, hoy 8:10");
    expect(at("2026-11-04T01:40:00Z")).toBe("52 min, ayer 22:40");
    expect(at("2026-10-30T10:30:00Z")).toBe("52 min, 30 oct 7:30");
  });
});
