import { expect, it } from "vitest";
import { isInvitation, notificationMark } from "./mark";

it("solo las reacciones llevan emoji", () => {
  expect(notificationMark({ type: "reaction_received", icon: "💪" })).toEqual({ kind: "emoji", emoji: "💪" });
  expect(notificationMark({ type: "rank_overtaken", icon: "📉" })).toEqual({ kind: "up" });
  expect(notificationMark({ type: "weekly_goal_met", icon: "✅" })).toEqual({ kind: "flame" });
  expect(notificationMark({ type: "season_started", icon: "🚀" })).toEqual({ kind: "clock" });
  expect(notificationMark({ type: "new_follower", icon: "👋" })).toEqual({ kind: "none" });
});

it("isInvitation separa la invitación de quien se unió", () => {
  expect(isInvitation({ type: "member_joined", href: "/groups/join?token=abc" })).toBe(true);
  expect(isInvitation({ type: "member_joined", href: "/group/g1" })).toBe(false);
});
