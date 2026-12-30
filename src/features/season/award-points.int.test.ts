import { beforeEach, describe, expect, it, vi } from "vitest";
import { blindSeason, NOW } from "@/tests/setup/blind-season";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn, revalidatePath: vi.fn() }));

import { getGroupPageData } from "@/src/features/group/page-data";
import { getMyGroups } from "@/src/features/group/my-groups";
import { getHomeSeasons } from "@/src/features/home/queries";
import { getSeasonFormData } from "./form-data";
import { getSeasonPageData } from "./results-data";

/** No aparece en ningún otro lado: si está en una respuesta, viajó. */
const BONUS = 197;

describe("cuántos puntos da cada premio", () => {
  beforeEach(resetDb);

  async function seed(showAwardPoints: boolean) {
    const seeded = await blindSeason("all", "live");
    await prisma.season.update({
      where: { id: seeded.season.id },
      data: { showAwards: true, showAwardPoints, awards: { deleteMany: {}, create: [{ awardType: "most_minutes", bonusPoints: BONUS }] } },
    });
    return seeded;
  }

  it.each([[false], [true]])("viaja solo si el admin lo muestra (%s); el premio se nombra siempre", async (shown) => {
    const { users, group, season } = await seed(shown);
    for (const u of [users.flor, users.fede]) {
      const viewer = { ...u, timezone: "America/Argentina/Buenos_Aires" };
      const page = await getGroupPageData(group.id, viewer, { now: NOW });
      expect(page!.current!.awards).toEqual([{ awardType: "most_minutes", bonusPoints: shown ? BONUS : null }]);
      const reads = [page, await getMyGroups(u.id, NOW), await getHomeSeasons(u.id, { now: NOW }), await getSeasonPageData(group.id, season.id, viewer, { now: NOW })];
      if (!shown) expect(JSON.stringify(reads)).not.toContain(String(BONUS));
    }
  });

  it("el formulario de edición los trae igual: si no, guardar los borraría", async () => {
    const { users, group, season } = await seed(false);
    expect((await getSeasonFormData(group.id, users.flor.id, season.id, NOW)).season!.awards).toEqual([{ awardType: "most_minutes", bonusPoints: BONUS }]);
  });
});
