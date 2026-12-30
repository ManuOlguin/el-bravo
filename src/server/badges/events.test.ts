import { describe, expect, it } from "vitest";
import { firstOfEach, seasonEvents, type SeasonResult } from "./events";

const at = new Date("2026-12-01T12:00:00Z");
const count = (r: Partial<SeasonResult>) => {
  const e = seasonEvents([{ at, rank: 1, activities: 5, people: 4, ...r }]);
  return [e.seasons_finished!.length, e.season_podiums!.length, e.season_titles!.length];
};

describe("seasonEvents: [terminadas, podios, ganadas]", () => {
  it.each([
    ["ganar entre cuatro", {}, [1, 1, 1]],
    ["tercero entre cuatro", { rank: 3 }, [1, 1, 0]],
    ["cuarto", { rank: 4, people: 6 }, [1, 0, 0]],
    ["ganar entre tres no es podio", { people: 3 }, [1, 0, 1]],
    ["competir solo no es ganar", { people: 1 }, [1, 0, 0]],
    ["no entrenó", { activities: 0 }, [0, 0, 0]],
  ])("%s", (_, r, expected) => expect(count(r)).toEqual(expected));
});

it("firstOfEach se queda con la primera vez de cada clave", () => {
  const rows = [{ k: "a", d: new Date(3) }, { k: "a", d: new Date(1) }, { k: "b", d: new Date(2) }];
  expect(firstOfEach(rows, (r) => r.k, (r) => r.d).map(Number)).toEqual([1, 2]);
});
