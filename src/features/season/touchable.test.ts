import { describe, expect, it } from "vitest";
import { pointActions } from "./touchable";

const group = {
  ownerId: "duenia",
  membersCanInvite: false,
  members: [
    { userId: "duenia", role: "admin" as const },
    { userId: "admin", role: "admin" as const },
    { userId: "fede", role: "member" as const },
    { userId: "nueva", role: "member" as const },
  ],
};
// Juli se fue y Leo fue expulsado con sus puntos anulados: ya no son miembros, pero están en la tabla. "nueva" no jugó.
const board = {
  rows: ["duenia", "admin", "fede"].map((userId) => ({ userId, state: "active" as const })),
  inactive: [{ userId: "juli", state: "left" as const }, { userId: "leo", state: "disqualified" as const }],
};
const owner = { userId: "duenia", role: "admin" as const };
const admin = { userId: "admin", role: "admin" as const };

describe("pointActions", () => {
  it("el dueño: toda la tabla, también quienes ya no están en el grupo", () => {
    for (const published of [false, true]) expect(pointActions(group, owner, board, { published })).toEqual({ annul: ["duenia", "admin", "fede", "juli"], restore: ["leo"] });
  });
  it("otro admin: antes de publicar, a quien no es admin; publicada, a nadie", () => {
    expect(pointActions(group, admin, board, { published: false })).toEqual({ annul: ["fede", "juli"], restore: ["leo"] });
    expect(pointActions(group, admin, board, { published: true })).toEqual({ annul: [], restore: [] });
  });
  it("en juego, solo a quien se fue", () => {
    for (const actor of [owner, admin]) expect(pointActions(group, actor, board, { published: false, live: true })).toEqual({ annul: ["juli"], restore: ["leo"] });
  });
  it("un miembro o una temporada sellada: nadie", () => {
    expect(pointActions(group, { userId: "fede", role: "member" }, board, { published: false, live: true })).toEqual({ annul: [], restore: [] });
    expect(pointActions(group, { userId: "fede", role: "member" }, board, { published: true })).toEqual({ annul: [], restore: [] });
    expect(pointActions(group, owner, null, { published: false })).toEqual({ annul: [], restore: [] });
  });
});
