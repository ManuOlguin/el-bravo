import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import type { WorkoutPoints } from "../points-breakdown";
import { WeekPoints } from "./WorkoutPoints";

const points = (id: string, groupName: string) =>
  ({ seasonId: `s-${id}`, seasonName: "Verano 26/27", groupId: `g-${id}`, groupName, total: 20, rows: [], week: { met: true, points: 30, bonus: 0 } }) as unknown as WorkoutPoints;

describe("la semana que cumpliste", () => {
  it("con el mismo nombre de temporada en dos grupos, cada bono dice de qué grupo es", () => {
    const html = renderToStaticMarkup(createElement(WeekPoints, { points: [points("a", "Los Bravos"), points("b", "Fútbol de los jueves")] }));
    const text = html.replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toMatch(/en Verano 26\/27 Los Bravos Semana cumplida \+30 .*en Verano 26\/27 Fútbol de los jueves Semana cumplida \+30/i);
    expect(html).toContain('href="/group/g-a"');
    expect(html).toContain('href="/group/g-b"');
  });
});
