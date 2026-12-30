import { describe, expect, it } from "vitest";
import { formatAwardValue } from "./award-format";

describe("formatAwardValue", () => {
  it("usa la unidad del premio", () => {
    expect(formatAwardValue("most_days", 14)).toBe("14 días");
    expect(formatAwardValue("most_days", 1)).toBe("1 día");
    expect(formatAwardValue("running", 80)).toBe("1 h 20 min");
    expect(formatAwardValue("volume", 12400)).toBe("12.400 kg");
  });
});
