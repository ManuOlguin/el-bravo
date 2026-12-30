import { describe, expect, it } from "vitest";
import { emojiFromKey, emojiKey, isReactionEmoji, keepOrder, MAX_DISTINCT_REACTIONS, toggleInSummary, type ReactionSummary } from "./reaction-types";

const me = { id: "me", name: "Fede" };
const nacho = { id: "n", name: "Nacho" };

describe("reaction-types", () => {
  it("claves: las de siempre y las del catálogo; fuera del catálogo, nada", () => {
    expect([emojiKey("💪"), emojiKey("🐐")]).toEqual(["muscle", "1f410"]);
    expect([emojiFromKey("salute"), emojiFromKey("1f410"), emojiFromKey("nope")]).toEqual(["🫡", "🐐", null]);
    expect([isReactionEmoji("🐐"), isReactionEmoji("🍆"), isReactionEmoji("fire")]).toEqual([true, false, false]);
    expect(() => emojiKey("🍆")).toThrow();
    expect(MAX_DISTINCT_REACTIONS).toBe(12);
  });

  it("alternar: sumarse, irse y estrenar un emoji, sin mover las fichas de lugar", () => {
    const start: ReactionSummary = [
      { emoji: "🔥", count: 2, mine: false, users: [nacho, { id: "l", name: "Lu" }] },
      { emoji: "💪", count: 1, mine: true, users: [me] },
    ];
    const joined = toggleInSummary(start, "🔥", me);
    expect(joined.map((s) => [s.emoji, s.count, s.mine])).toEqual([["🔥", 3, true], ["💪", 1, true]]);
    expect(joined[0].users.map((u) => u.id)).toEqual(["n", "l", "me"]);
    const left = toggleInSummary(joined, "💪", me);
    expect(left.map((s) => s.emoji)).toEqual(["🔥"]);
    const fresh = toggleInSummary(left, "🐐", me);
    expect(fresh.map((s) => [s.emoji, s.count, s.mine])).toEqual([["🔥", 3, true], ["🐐", 1, true]]);
    // No cambia lo que recibió.
    expect(start[0].users).toHaveLength(2);
    expect(start[0].mine).toBe(false);
  });

  it("keepOrder: lo que vuelve del servidor conserva el lugar que tenía en pantalla; lo nuevo va al final", () => {
    const on = (emoji: string, count: number) => ({ emoji, count, mine: false, users: [] });
    const kept = keepOrder([on("💪", 1), on("🔥", 1)], [on("🔥", 2), on("🐐", 1), on("💪", 1)]);
    expect(kept.map((s) => [s.emoji, s.count])).toEqual([["💪", 1], ["🔥", 2], ["🐐", 1]]);
    expect(keepOrder([], [on("🔥", 2), on("💪", 1)]).map((s) => s.emoji)).toEqual(["🔥", "💪"]);
  });
});
