import { describe, expect, it } from "vitest";
import { nextStep, type DeliveryStep } from "./steps";

const walk = (awards: number, podium: number) => {
  const out: DeliveryStep[] = [{ kind: "opening" }];
  while (out[out.length - 1].kind !== "final") out.push(nextStep(out[out.length - 1], { awards, podium }));
  return out.map((s) => (s.kind === "award" ? `${s.index}${s.shown ? "!" : "?"}` : s.kind === "podium" ? `p${s.up}` : s.kind));
};

describe("nextStep", () => {
  it("cada premio primero tapado, después el podio de a uno", () => expect(walk(2, 3)).toEqual(["opening", "0?", "0!", "1?", "1!", "p1", "p2", "p3", "final"]));
  it("sin premios va directo al podio", () => expect(walk(0, 3)).toEqual(["opening", "p1", "p2", "p3", "final"]));
  it("con menos de tres personas, el podio que haya", () => expect(walk(0, 1)).toEqual(["opening", "p1", "final"]));
  it("sin nadie en la tabla no se traba", () => expect(walk(0, 0)).toEqual(["opening", "final"]));
});
