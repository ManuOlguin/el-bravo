import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { elsewhere, liveBlock, signInOnce, storedLive, user } from "./fixtures/helpers";

/**
 * Quitar una serie: desde su hoja, que se abre tocando el número, o corriendo la fila hacia la izquierda.
 * El dedo va por CDP: Playwright solo sabe tocar.
 */
const ID = "e2e-swipe";
const BENCH = "Press de Banca";
const SCREENS = [
  { where: "el editor", url: `/routines/${ID}/edit`, kilos: (n: string) => `Kilos de la serie ${n}` },
  { where: "en vivo", url: `/routines/${ID}/live`, kilos: (n: string) => `Kilos, serie ${n} de ${BENCH}` },
  { where: "registrar", url: `/workout/new?routine=${ID}`, kilos: (n: string) => `Kilos, serie ${n} de ${BENCH}` },
] as const;
const [EDITOR, LIVE] = SCREENS;
const REMOVED = "Borraste la serie 3.";

signInOnce("wilma");
test.beforeAll(async () => {
  await elsewhere("DELETE FROM Routine WHERE id = ?", [ID]);
  await elsewhere("INSERT INTO Routine (id, name, userId) VALUES (?, 'Para deslizar', ?)", [ID, user("wilma").id]);
  // Press de Banca lleva un calentamiento adelante: la fila "3" es la cuarta.
  for (const [i, [name, kinds]] of ([[BENCH, ["warmup", "normal", "normal", "normal"]], ["Sentadillas", ["normal"]]] as const).entries()) {
    await elsewhere("INSERT INTO RoutineExercise (id, routineId, exerciseId, position, restSeconds) SELECT ?, ?, id, ?, 90 FROM Exercise WHERE name = ? LIMIT 1", [`${ID}-${i}`, ID, String(i), name]);
    for (const [j, kind] of kinds.entries())
      await elsewhere("INSERT INTO RoutineSet (id, routineExerciseId, position, kind, targetReps, targetWeightKg) VALUES (?, ?, ?, ?, ?, 40)", [`${ID}-${i}-${j}`, `${ID}-${i}`, String(j), kind, String(10 + j)]);
  }
});
test.afterAll(() => elsewhere("DELETE FROM Routine WHERE id = ?", [ID]));

/** El botón con el número de cada serie. */
const numbers = (page: Page, exercise = BENCH) => liveBlock(page, exercise).getByRole("button", { name: /^Tipo de la serie|Cambiar tipo$/ });
const labels = async (page: Page) => (await numbers(page).allInnerTexts()).map((t) => t.trim());
const sheet = (page: Page, n: string, exercise = BENCH) => page.getByRole("dialog", { name: `Serie ${n} · ${exercise}`, exact: true });
const anyDialog = (page: Page) => page.locator("dialog[open]");

/** La fila entera, que es lo que se corre. */
const row = (page: Page, i: number, exercise = BENCH) => numbers(page, exercise).nth(i).locator("xpath=ancestor::*[@data-swipe]");
const quitar = (page: Page) => page.getByRole("button", { name: /^Borrar la serie / });
type Point = { x: number; y: number };
const middle = async (l: Locator): Promise<Point> => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Apoya el dedo, lo lleva y lo levanta. Al final lo frena, para que cuente dónde quedó y no el envión. */
async function slide(page: Page, from: Point, dx: number, dy = 0) {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] });
  await send("touchStart", from);
  for (let i = 1; i <= 10; i++) {
    await send("touchMove", { x: from.x + (dx * i) / 10, y: from.y + (dy * i) / 10 });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  await send("touchEnd");
  await cdp.detach().catch(() => {});
}
/** Cuánto se corrió lo de adentro de la fila. */
const shift = async (page: Page, i: number) => {
  const [n, r] = [(await numbers(page).nth(i).boundingBox())!, (await row(page, i).boundingBox())!];
  return n.x - r.x;
};

async function openAt(page: Page, url: string) {
  await page.goto(url);
  await expect(numbers(page)).toHaveCount(4);
  // Hasta que React esté: el menú abre y cierra.
  await page.getByRole("button", { name: `Opciones de ${BENCH}` }).tap();
  await expect(page.getByRole("dialog", { name: BENCH, exact: true })).toBeVisible();
  await page.goBack();
  await expect(anyDialog(page)).toHaveCount(0);
  await numbers(page).nth(3).evaluate((e) => e.scrollIntoView({ block: "center" }));
}
async function undoBrings3Back(page: Page, kilos: string) {
  await expect.poll(() => labels(page)).toEqual(["W", "1", "2"]);
  await expect(page.getByText(REMOVED, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Deshacer" }).tap();
  await expect.poll(() => labels(page)).toEqual(["W", "1", "2", "3"]);
  await expect(page.getByLabel(kilos, { exact: true }).first()).toHaveValue("40");
}

for (const s of SCREENS) {
  test.describe(s.where, () => {
    test("tocar el número abre la hoja; Quitar va primero, y Deshacer la devuelve", async ({ page }) => {
      await openAt(page, s.url);
      const b = (await numbers(page).nth(3).boundingBox())!;
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      await numbers(page).nth(3).tap();
      const buttons = await sheet(page, "3").getByRole("button").allInnerTexts();
      expect(buttons.map((t) => t.trim()).filter(Boolean)[0]).toBe("Borrar esta serie");
      await expect(sheet(page, "3").getByRole("group", { name: "Tipo de serie" }).getByRole("button")).toHaveCount(5);
      await sheet(page, "3").getByRole("button", { name: "Borrar esta serie" }).tap();
      await expect(anyDialog(page)).toHaveCount(0);
      await undoBrings3Back(page, s.kilos("3"));
    });

    test("correr la fila muestra Quitar y no quita; tocarlo sí, y Deshacer la devuelve", async ({ page }) => {
      await openAt(page, s.url);
      await expect(quitar(page)).toHaveCount(0);
      await slide(page, await middle(page.getByLabel(s.kilos("3"), { exact: true }).first()), -120);
      await expect(quitar(page)).toHaveCount(1);
      await expect(quitar(page)).toHaveAccessibleName(`Borrar la serie 3 de ${BENCH}`);
      expect(await labels(page)).toEqual(["W", "1", "2", "3"]);
      // El dedo pasó por un campo y no lo tocó.
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
      await expect(row(page, 3)).toHaveAttribute("data-swipe", "open");
      const boxes = async () => [(await quitar(page).boundingBox())!, (await row(page, 3).boundingBox())!];
      // Contra el borde derecho de la fila, cuando termina de correrse.
      await expect.poll(async () => boxes().then(([b, r]) => Math.round(r.x + r.width - 3 - b.x - b.width))).toBe(0);
      const [b, r] = await boxes();
      expect(Math.abs(b.height - (r.height - 6))).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await quitar(page).tap();
      await undoBrings3Back(page, s.kilos("3"));
      await expect(quitar(page)).toHaveCount(0);
    });

    test("una sola abierta; tocar en otro lado, traerla de vuelta o abrir una hoja la cierra", async ({ page }) => {
      await openAt(page, s.url);
      const from = async (i: number) => middle(page.getByLabel(s.kilos(["W", "1", "2", "3"][i]), { exact: true }).first());
      await slide(page, await from(2), -120);
      await expect(row(page, 2)).toHaveAttribute("data-swipe", "open");
      await slide(page, await from(3), -120);
      await expect(row(page, 3)).toHaveAttribute("data-swipe", "open");
      await expect(quitar(page)).toHaveCount(1);
      // Traerla de vuelta.
      await slide(page, await from(3), 110);
      await expect(quitar(page)).toHaveCount(0);
      // Tocar la propia fila corrida solo la cierra: ni el campo ni el número reciben el toque.
      await slide(page, await from(3), -120);
      await expect(quitar(page)).toHaveCount(1);
      const field = await from(3);
      await page.touchscreen.tap(field.x, field.y);
      await expect(quitar(page)).toHaveCount(0);
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
      // Tocar otra cosa: el menú se abre igual.
      await slide(page, await from(3), -120);
      await expect(quitar(page)).toHaveCount(1);
      await numbers(page).nth(1).tap();
      await expect(sheet(page, "1")).toBeVisible();
      await expect(row(page, 3)).toHaveAttribute("data-swipe", "closed");
      await page.goBack();
      await expect(anyDialog(page)).toHaveCount(0);
      await expect(quitar(page)).toHaveCount(0);
    });

    test("para abajo es scroll, y correr la página la cierra; un toque sigue siendo un toque", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 480 });
      await openAt(page, s.url);
      const field = page.getByLabel(s.kilos("3"), { exact: true }).first();
      const before = (await field.boundingBox())!.y;
      await slide(page, await middle(field), -30, -120);
      await expect(quitar(page)).toHaveCount(0);
      expect((await field.boundingBox())!.y).toBeLessThan(before - 25);
      await field.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(200);
      await slide(page, await middle(field), -120);
      await expect(quitar(page)).toHaveCount(1);
      const other = page.getByRole("button", { name: `Opciones de ${BENCH}` }).first();
      await other.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await expect(quitar(page)).toHaveCount(0);
      await field.tap();
      await expect(field).toBeFocused();
      await slide(page, await middle(field), 90);
      expect(Math.abs((await shift(page, 3)) - (await shift(page, 2)))).toBeLessThanOrEqual(1);
    });

    test("a 320 px y letra al doble, abierta y con su hoja, nada desborda", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.addInitScript(() => addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = "200%")));
      await openAt(page, s.url);
      // La ficha no pisa la vez pasada ni los campos.
      const chip = (await numbers(page).nth(3).locator("span").boundingBox())!;
      const next = s === LIVE ? page.getByRole("button", { name: /^Vez pasada.*serie 3 de/ }) : page.getByLabel(s.kilos("3"), { exact: true }).first();
      expect(chip.x + chip.width).toBeLessThanOrEqual((await next.boundingBox())!.x);
      await slide(page, await middle(page.getByLabel(s.kilos("3"), { exact: true }).first()), -120);
      await expect(row(page, 3)).toHaveAttribute("data-swipe", "open");
      await page.waitForTimeout(300);
      const b = (await quitar(page).boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(320);
      expect(await quitar(page).evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await slide(page, { x: 100, y: b.y + b.height / 2 }, 110);
      await expect(quitar(page)).toHaveCount(0);
      await numbers(page).nth(3).tap();
      await expect(sheet(page, "3").getByRole("button", { name: "Borrar esta serie" })).toBeInViewport();
    });
  });
}

test("en vivo: el tilde se toca igual, y correr la fila desde el tilde no la marca", async ({ page }) => {
  await openAt(page, LIVE.url);
  const done = async () => (await storedLive(page, ID))?.draft.exercises[0].sets.map((x) => x.completed);
  await page.getByRole("button", { name: `Serie W de ${BENCH} hecha` }).tap();
  await expect.poll(done).toEqual([true, false, false, false]);
  await slide(page, await middle(page.getByRole("button", { name: `Serie 3 de ${BENCH} hecha` })), -120);
  await expect(quitar(page)).toHaveCount(1);
  await page.waitForTimeout(500);
  expect(await done()).toEqual([true, false, false, false]);
});

test("un segundo dedo en la fila no la deja trabada a mitad de camino", async ({ page }) => {
  await openAt(page, LIVE.url);
  const at = await middle(page.getByLabel(LIVE.kilos("3"), { exact: true }).first());
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...xs: number[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: xs.map((x, id) => ({ x, y: at.y, id })) });
  await touch("touchStart", at.x);
  for (const dx of [10, 20, 30, 40]) await touch("touchMove", at.x - dx);
  await touch("touchStart", at.x - 40, at.x + 60);
  await page.waitForTimeout(150);
  await touch("touchEnd");
  await expect(quitar(page)).toHaveCount(0);
  await expect.poll(async () => Math.abs((await shift(page, 3)) - (await shift(page, 2)))).toBeLessThanOrEqual(1);
});

test("en el editor, la única serie no se puede quitar: ni deslizando ni desde la hoja", async ({ page }) => {
  await openAt(page, EDITOR.url);
  const only = numbers(page, "Sentadillas");
  await only.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const at = await middle(only);
  await slide(page, { x: at.x + 180, y: at.y }, -120);
  await expect(quitar(page)).toHaveCount(0);
  expect((await middle(only)).x).toBe(at.x);
  await only.tap();
  const s = sheet(page, "1", "Sentadillas");
  await expect(s.getByText("Es la única serie. Para sacarla, quitá el ejercicio.")).toBeVisible();
  await expect(s.getByRole("button", { name: "Borrar esta serie" })).toHaveCount(0);
});

test("en vivo y al registrar, la única sí", async ({ page }) => {
  for (const s of SCREENS.slice(1)) {
    await openAt(page, s.url);
    const only = numbers(page, "Sentadillas");
    await only.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const at = await middle(only);
    await slide(page, { x: at.x + 180, y: at.y }, -120);
    await quitar(page).tap();
    await expect(page.getByText("Borraste la serie 1.", { exact: true })).toBeVisible();
  }
});
