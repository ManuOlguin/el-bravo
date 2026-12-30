import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { RoutineCover } from "@/src/components/game";
import type { RoutineListItem } from "@/src/server/routines/service";
import type { UserStats } from "@/src/server/stats";
import type { PublicProfile } from "@/src/server/social/profile";
import { OwnProfile } from "./OwnProfile";
import { PersonProfile } from "./PersonProfile";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/profile", unstable_rethrow: () => undefined }));
vi.mock("@/src/server/actions/social", () => ({}));

// Con todos los grupos iguales daría "cuerpo completo"; por lo que se entrena, es de piernas.
const routine: RoutineListItem = {
  id: "r1",
  name: "Lunes",
  exerciseCount: 3,
  setCount: 10,
  groupKeys: ["legs", "chest"],
  visibility: "public",
  copiedFromUserName: null,
  muscles: [{ groupKey: "legs", weight: 9 }, { groupKey: "chest", weight: 1 }],
  lastUsedAt: null,
  uses: 0,
};
const profile = {
  user: { id: "u1", name: "Flor", initials: "FL", photoUrl: null, bio: null, createdAt: new Date("2026-01-05T12:00:00Z"), weeklyGoal: 3 },
  counts: { followers: 0, following: 0, workouts: 3 },
  relation: { isFollowing: false, followsMe: false },
  sharedGroups: [],
  recentActivities: [],
} as unknown as PublicProfile;
const stats = { totals: { workouts: 3, minutes: 90 }, currentStreakWeeks: 1, perfectWeeks: 1, goalProgress: [{ weekKey: "2026-01-05", goal: 3, done: 3, extra: 0, current: true }], thisWeek: { workouts: 3, done: 1, goal: 3 } } as unknown as UserStats;
const common = { profile, badges: [], routines: [routine], seasons: [], awards: [], groupSizes: new Map<string, number>(), tz: "America/Argentina/Buenos_Aires" };

/** El dibujo de la portada, sin el tamaño. */
const drawing = (out: string) => [...out.matchAll(/<path[^>]*? d="([^"]+)"/g)].map((m) => m[1]);
const expected = drawing(html(h(RoutineCover, { routine })));

it("tu perfil muestra la misma portada que Rutinas", () => {
  const out = html(h(OwnProfile, { ...common, stats }));
  expect(expected.length).toBeGreaterThan(0);
  expect(drawing(out)).toEqual(expect.arrayContaining(expected));
});

it("el perfil de otra persona, también", () => {
  const out = html(h(PersonProfile, { ...common, badges: { badges: [], total: 0 }, stats, mutual: { count: 0, top: [] }, sports: new Map() }));
  expect(drawing(out)).toEqual(expect.arrayContaining(expected));
});
