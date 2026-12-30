import { describe, expect, it } from "vitest";
import { leaderText } from "./award-leader";

const people = [
  { userId: "fede", shortName: "Fede", who: { you: true } },
  { userId: "flor", shortName: "Flor", who: {} },
  { userId: "nacho", shortName: "Nacho", who: {} },
  { userId: "maca", shortName: "Maca", who: {} },
];
const text = (...userIds: string[]) => leaderText({ awardType: "most_days", value: 15, userIds }, people);

describe("leaderText", () => {
  it("quién va ganando y con cuánto", () => {
    expect(text("flor")).toBe("Va Flor, con 15 días");
    expect(text("fede")).toBe("Vas vos, con 15 días");
  });
  it("empates: vos primero, y con más de tres, los dos primeros", () => {
    expect(text("flor", "nacho")).toBe("Van Flor y Nacho, con 15 días");
    expect(text("flor", "fede")).toBe("Van vos y Flor, con 15 días");
    expect(text("flor", "nacho", "maca")).toBe("Van Flor, Nacho y Maca, con 15 días");
    expect(text("flor", "nacho", "maca", "fede")).toBe("Van vos, Flor y 2 más, con 15 días");
  });
  it("quien ya no está en la tabla no se nombra", () => expect(text("otra")).toBeUndefined());
});
