import { describe, expect, it } from "vitest";
import { mergeRecent, pushRecent, readRecent, RECENT_REACTIONS_KEY, RECENT_REACTIONS_MAX } from "./recent-reactions";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}
const throwing = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("reacciones recientes", () => {
  it("las nuevas van primero, sin repetir, y entran seis", () => {
    expect(RECENT_REACTIONS_MAX).toBe(6);
    expect(mergeRecent(["🔥", "💪"], ["🐐"])).toEqual(["🐐", "🔥", "💪"]);
    expect(mergeRecent(["🔥", "💪", "🐐"], ["💪"])).toEqual(["💪", "🔥", "🐐"]);
    expect(mergeRecent(["1", "2", "3", "4", "5", "6"], ["7"])).toEqual(["7", "1", "2", "3", "4", "5"]);
  });

  it("persiste y lee en orden", () => {
    const s = memoryStorage();
    pushRecent(["🔥"], s);
    pushRecent(["🐐"], s);
    expect(readRecent(s)).toEqual(["🐐", "🔥"]);
    expect(JSON.parse(s.data.get(RECENT_REACTIONS_KEY)!)).toEqual(["🐐", "🔥"]);
  });

  it("lo que no es un emoji del catálogo no vuelve: basura, o un emoji que salió", () => {
    expect(readRecent(memoryStorage({ [RECENT_REACTIONS_KEY]: JSON.stringify(["🔥", "🍆", 3, "<b>", "🐐"]) }))).toEqual(["🔥", "🐐"]);
    expect(readRecent(memoryStorage({ [RECENT_REACTIONS_KEY]: "no es json" }))).toEqual([]);
    expect(readRecent(memoryStorage({ [RECENT_REACTIONS_KEY]: '{"a":1}' }))).toEqual([]);
  });

  it("sin almacenamiento, o si falla, no rompe", () => {
    expect(readRecent(null)).toEqual([]);
    expect(readRecent(throwing)).toEqual([]);
    expect(pushRecent(["🔥"], throwing)).toEqual(["🔥"]);
    expect(pushRecent(["🔥"], undefined)).toEqual(["🔥"]);
  });
});
