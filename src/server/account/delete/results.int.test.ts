import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { cookieJar, resetNextMocks } from "@/src/server/account/testing/next-mocks";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("@/src/server/account/testing/next-mocks")).nextHeadersMock);
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn, revalidatePath: vi.fn() }));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { GET as downloadPdf } from "@/app/api/seasons/[seasonId]/results.pdf/route";
import { getGroupPageData } from "@/src/features/group/page-data";
import { deliveryOf } from "@/src/features/season/delivery/build";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { awardProps, openedLine, openedNote, podiumEntries } from "@/src/features/season/results-view";
import {
  deleteSeasonAction, openSeasonResultsAction, publishSeasonResultsAction, reopenSeasonAction, requestResultsPdfAction,
} from "@/src/server/actions/seasons";
import { SESSION_COOKIE, signSessionToken } from "@/src/server/auth/session";
import { transferGroupOwnership } from "@/src/server/groups/membership";
import { finalizeSeason } from "@/src/server/scoring";
import { publishUntouchedSeasons } from "@/src/server/seasons/lifecycle";
import { getResultsDocument } from "@/src/server/seasons/results";
import { closeAccount, finishDeletedAccount } from "./index";
import { makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train, TZ } from "./testing/fixtures";
import { resetStorageMock } from "./testing/storage-mock";

/** Un nombre que no aparece en ningún otro dato de prueba. */
const NAME = "Zulma-Quirquincho";
const DENIED = { ok: false, error: "No tenés permiso para hacer esto." };
const as = async (u: { id: string; email: string }) => {
  cookieJar.set(SESSION_COOKIE, await signSessionToken({ userId: u.id, email: u.email, ver: 0 }));
};

beforeEach(async () => {
  await resetDb();
  resetNextMocks();
  resetStorageMock();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

/** Ana ganó una temporada cerrada y sin publicar. Beto es el dueño; las dos son admins. */
async function sealed() {
  const [ana, beto] = [await makeUser(NAME), await makeUser("Beto")];
  const cat = await makeCategory();
  const group = await makeGroup("G", [beto.id, ana.id]);
  await prisma.groupMember.updateMany({ data: { role: "admin" } });
  await train(ana.id, cat.id, MONDAY, 4);
  await train(beto.id, cat.id, MONDAY, 2);
  const season = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-08", bonus: 50 });
  await finalizeSeason(season.id, { publish: false, now: NOW });
  return { ana, beto, group, season, viewer: { id: beto.id, timezone: TZ } };
}

const cut = async (id: string) => void (await closeAccount(id, NOW));
const whole = async (id: string) => {
  await cut(id);
  expect(await finishDeletedAccount(id, { now: NOW, backoffMs: 0 })).toBe(true);
};

describe.each([["cortada antes de la limpieza", cut], ["borrada del todo", whole]])("resultados con una cuenta %s", (_, remove) => {
  it("abrió los resultados: la línea queda, sin decir quién", async () => {
    const { ana, group, season, viewer } = await sealed();
    await as(ana);
    expect(await openSeasonResultsAction(season.id)).toMatchObject({ ok: true });
    await remove(ana.id);
    const page = (await getSeasonPageData(group.id, season.id, viewer, { now: NOW }))!;
    expect(openedNote(page.openedBy)).toBe("Todavía no se publicaron. El grupo ve que un admin los abrió.");
    const { openedBy } = await getGroupPageData(group.id, viewer, { now: NOW });
    expect(openedLine(openedBy!)).toBe("Un admin vio los resultados para preparar la entrega.");
    expect(JSON.stringify([page, openedBy])).not.toContain(NAME);
  });

  it("ganó: la entrega, el podio y los premios dicen «Cuenta eliminada», sin foto ni link", async () => {
    const { ana, beto, group, season, viewer } = await sealed();
    await remove(ana.id);
    await as(beto);
    expect(await publishSeasonResultsAction(season.id, "app")).toMatchObject({ ok: true });
    const page = (await getSeasonPageData(group.id, season.id, viewer, { now: NOW }))!;
    const gone = { name: "Cuenta eliminada", initials: "", photoUrl: null };
    expect(podiumEntries(page.board!)[0]).toMatchObject({ who: gone, hasProfile: false, rank: 1 });
    expect(awardProps(page.awards[0]).winners).toEqual([{ who: expect.objectContaining(gone), value: "4 días", href: undefined }]);
    const delivery = deliveryOf(page);
    expect(delivery.winner).toMatchObject({ names: "Cuenta eliminada", faces: [gone] });
    expect(delivery.awards[0]).toMatchObject({ names: "Cuenta eliminada", faces: [gone] });
    expect(delivery.podium[0]).toMatchObject({ who: gone, hasProfile: false });
    expect(JSON.stringify([page, delivery, await getGroupPageData(group.id, viewer, { now: NOW })])).not.toContain(NAME);
  });

  it("el PDF sale, y la nombra igual", async () => {
    const { ana, beto, season } = await sealed();
    await remove(ana.id);
    const doc = await getResultsDocument(season.id);
    expect([doc.podium[0].name, doc.table[0].name, doc.awards[0].winners]).toEqual(["Cuenta eliminada", "Cuenta eliminada", ["Cuenta eliminada"]]);
    expect(JSON.stringify(doc)).not.toContain(NAME);
    await as(beto);
    const link = await requestResultsPdfAction(season.id);
    if (!link.ok) throw new Error(link.error);
    const res = await downloadPdf(new Request(`http://test${link.data.url}`), { params: Promise.resolve({ seasonId: season.id }) });
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

/** Lo que pasa hoy, escrito para que un cambio se note. */
describe("quien borra su cuenta con una temporada cerrada sin publicar", () => {
  it("si es dueño, primero pasa el grupo; el nuevo dueño puede todo", async () => {
    const { ana, beto, group, season } = await sealed();
    await expect(closeAccount(beto.id, NOW)).rejects.toThrow("Sos dueño de G. Antes de borrar tu cuenta, pasale el grupo a otra persona.");
    await transferGroupOwnership(beto.id, group.id, ana.id);
    await whole(beto.id);
    await as(ana);
    expect(await openSeasonResultsAction(season.id)).toMatchObject({ ok: true });
    expect(await publishSeasonResultsAction(season.id)).toMatchObject({ ok: true });
    expect(await reopenSeasonAction(season.id)).toMatchObject({ ok: true });
    expect(await deleteSeasonAction(season.id)).toMatchObject({ ok: true });
  });

  it("un grupo viejo sin dueño: otro admin abre y publica, pero nadie puede reabrir ni borrar", async () => {
    const { ana, beto, group, season } = await sealed();
    await prisma.group.update({ where: { id: group.id }, data: { ownerId: null } });
    await whole(beto.id); // queda Ana, que es admin: no lo frena
    expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).ownerId).toBeNull();
    await as(ana);
    expect(await openSeasonResultsAction(season.id)).toMatchObject({ ok: true });
    expect(await publishSeasonResultsAction(season.id)).toMatchObject({ ok: true });
    expect(await reopenSeasonAction(season.id)).toMatchObject(DENIED);
    expect(await deleteSeasonAction(season.id)).toMatchObject(DENIED);
  });

  it("si la había abierto y después borró su cuenta, no se publica sola: espera a otro admin", async () => {
    const { ana, season } = await sealed();
    await as(ana);
    await openSeasonResultsAction(season.id);
    await whole(ana.id);
    expect(await publishUntouchedSeasons(new Date(NOW.getTime() + 30 * 86_400_000))).toEqual([]);
  });
});
