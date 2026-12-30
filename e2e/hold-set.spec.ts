import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { HOLD_HINT, HOLD_HINT_KEY } from "../src/features/workout/hold-hint";
import { elsewhere, liveBlock, signInOnce, storedLive, user } from "./fixtures/helpers";

/** Mantener apretada una serie abre su hoja, para quitarla o cambiarle el tipo. El dedo va por CDP: Playwright solo sabe tocar. */
const ID = "e2e-hold";
const BENCH = "Press de Banca";
const SCREENS = [
  { where: "el editor", url: `/routines/${ID}/edit`, kilos: (n: string) => `Kilos de la serie ${n}`, removed: "Quitaste la serie" },
  { where: "en vivo", url: `/routines/${ID}/live`, kilos: (n: string) => `Kilos, serie ${n} de ${BENCH}`, removed: "Quitaste la serie 3." },
  { where: "registrar", url: `/workout/new?routine=${ID}`, kilos: (n: string) => `Kilos, serie ${n} de ${BENCH}`, removed: "Quitaste la serie 3." },
] as const;
const LIVE = SCREENS[1];

signInOnce("wilma");
test.beforeAll(async () => {
  await elsewhere("DELETE FROM Routine WHERE id = ?", [ID]);
  await elsewhere("INSERT INTO Routine (id, name, userId) VALUES (?, 'Para mantener', ?)", [ID, user("wilma").id]);
  // Press de Banca lleva un calentamiento adelante: la fila "3" es la cuarta.
  for (const [i, [name, kinds]] of ([[BENCH, ["warmup", "normal", "normal", "normal"]], ["Sentadillas", ["normal"]]] as const).entries()) {
    await elsewhere("INSERT INTO RoutineExercise (id, routineId, exerciseId, position, restSeconds) SELECT ?, ?, id, ?, 90 FROM Exercise WHERE name = ? LIMIT 1", [`${ID}-${i}`, ID, String(i), name]);
    for (const [j, kind] of kinds.entries())
      await elsewhere("INSERT INTO RoutineSet (id, routineExerciseId, position, kind, targetReps, targetWeightKg) VALUES (?, ?, ?, ?, ?, 40)", [`${ID}-${i}-${j}`, `${ID}-${i}`, String(j), kind, String(10 + j)]);
  }
});
test.afterAll(() => elsewhere("DELETE FROM Routine WHERE id = ?", [ID]));

type Point = { x: number; y: number };
const finger = (cdp: CDPSession, page: Page) => ({
  down: (p: Point) => cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }),
  up: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
  async slide(x: number, from: number, to: number, steps = 8) {
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from + ((to - from) * i) / steps }] });
      await page.waitForTimeout(16);
    }
  },
});
const middle = async (l: Locator): Promise<Point> => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const zones = (page: Page) => liveBlock(page, BENCH).locator("[data-set-hold]");
const labels = async (page: Page) => (await zones(page).getByRole("button").filter({ hasText: /^(W|A|D|F|\d+)$/ }).allInnerTexts()).map((t) => t.trim());
const sheet = (page: Page, n: string) => page.getByRole("dialog", { name: `Serie ${n} · ${BENCH}`, exact: true });
const anyDialog = (page: Page) => page.locator("dialog[open]");

async function openAt(page: Page, url: string) {
  await page.goto(url);
  await expect(zones(page)).toHaveCount(4);
  // Hasta que React esté: el menú abre y cierra.
  await page.getByRole("button", { name: `Opciones de ${BENCH}` }).tap();
  await expect(page.getByRole("dialog", { name: BENCH, exact: true })).toBeVisible();
  await page.goBack();
  await expect(anyDialog(page)).toHaveCount(0);
  await zones(page).nth(3).evaluate((e) => e.scrollIntoView({ block: "center" }));
  return finger(await page.context().newCDPSession(page), page);
}

for (const s of SCREENS) {
  test.describe(s.where, () => {
    test("mantener el número abre la hoja de esa serie; quitar, y Deshacer la devuelve", async ({ page }) => {
      const touch = await openAt(page, s.url);
      const row = zones(page).nth(3).locator("..");
      const colour = () => zones(page).nth(3).getByRole("button").first().evaluate((e) => getComputedStyle(e).color);
      const before = await colour();
      await touch.down(await middle(zones(page).nth(3).getByRole("button").first()));
      await expect.poll(colour, { intervals: [20] }).not.toBe(before); // la fila se aclara
      await expect(sheet(page, "3")).toBeVisible();
      await touch.up();
      // Soltar no toca lo que quedó debajo del dedo.
      await page.waitForTimeout(500);
      await expect(sheet(page, "3")).toBeVisible();
      await expect(row).toBeAttached();
      expect(await colour()).toBe(before);
      expect(await page.evaluate(() => String(getSelection()))).toBe("");

      const buttons = await sheet(page, "3").getByRole("button").allInnerTexts();
      expect(buttons.map((t) => t.trim()).filter(Boolean)[0]).toBe("Quitar esta serie");
      await expect(sheet(page, "3").getByRole("group", { name: "Tipo de serie" }).getByRole("button")).toHaveCount(5);
      await sheet(page, "3").getByRole("button", { name: "Quitar esta serie" }).tap();
      await expect(anyDialog(page)).toHaveCount(0);
      expect(await labels(page)).toEqual(["W", "1", "2"]);
      await expect(page.getByText(s.removed, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Deshacer" }).tap();
      await expect.poll(() => labels(page)).toEqual(["W", "1", "2", "3"]);
      await expect(page.getByLabel(s.kilos("3"), { exact: true }).first()).toHaveValue("40");
    });

    test("vale desde el borde de la tarjeta, y el toque corto en el número sigue abriendo la hoja", async ({ page }) => {
      const touch = await openAt(page, s.url);
      const card = (await liveBlock(page, BENCH).boundingBox())!;
      const at = await middle(zones(page).nth(1));
      await touch.down({ x: card.x + 3, y: at.y });
      await expect(sheet(page, "1")).toBeVisible();
      await touch.up();
      await page.waitForTimeout(500);
      await page.goBack();
      await expect(anyDialog(page)).toHaveCount(0);
      const number = zones(page).nth(0).getByRole("button").first();
      const b = (await number.boundingBox())!;
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      await number.tap();
      await expect(sheet(page, "W")).toBeVisible();
    });

    test("ni los campos ni el tilde: mantenerlos no abre nada, y correr el dedo es scroll", async ({ page }) => {
      const touch = await openAt(page, s.url);
      const kilos = page.getByLabel(s.kilos("3"), { exact: true }).first();
      const box = (await kilos.boundingBox())!;
      const zone = (await zones(page).nth(3).boundingBox())!;
      // La zona llega hasta el campo y no lo pisa.
      expect(Math.abs(zone.x + zone.width - box.x)).toBeLessThanOrEqual(1.5);
      const points = [await middle(kilos), { x: box.x + 3, y: box.y + box.height / 2 }];
      if (s === LIVE) points.push(await middle(page.getByRole("button", { name: `Serie 3 de ${BENCH} hecha` })));
      for (const p of points) {
        await touch.down(p);
        await page.waitForTimeout(700);
        await expect(anyDialog(page)).toHaveCount(0);
        await touch.up();
      }
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const h = await middle(zones(page).nth(3).getByRole("button").first());
      await touch.down(h);
      await touch.slide(h.x, h.y, h.y - 150);
      await page.waitForTimeout(600);
      await touch.up();
      await expect(anyDialog(page)).toHaveCount(0);
      // En vivo la lista es corta y puede no tener adónde correrse.
      if (s !== LIVE) expect((await zones(page).nth(3).boundingBox())!.y).toBeLessThan(zone.y - 60);
    });

    test("mantener el nombre del ejercicio sigue ordenando", async ({ page }) => {
      const touch = await openAt(page, s.url);
      const head = page.locator("[data-sort-anchor]").first();
      await head.evaluate((e) => e.scrollIntoView({ block: "center" }));
      const b = (await head.boundingBox())!;
      await touch.down({ x: b.x + 40, y: b.y + 15 });
      await expect(page.getByRole("dialog", { name: "Ordenar" })).toBeVisible();
      await expect(anyDialog(page)).toHaveCount(1);
      await touch.up();
    });

    test("el aviso aparece una vez y no vuelve", async ({ page }) => {
      await page.goto("/home");
      await page.evaluate((k) => localStorage.removeItem(k), HOLD_HINT_KEY);
      await page.goto(s.url);
      await expect(zones(page)).toHaveCount(4);
      await zones(page).nth(3).evaluate((e) => e.scrollIntoView({ block: "center" }));
      await expect(page.getByText(HOLD_HINT, { exact: true })).toBeVisible();
      for (const next of SCREENS) {
        await page.goto(next.url);
        await expect(zones(page)).toHaveCount(4);
        await zones(page).nth(3).evaluate((e) => e.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(1800);
        await expect(page.getByText(HOLD_HINT, { exact: true })).toHaveCount(0);
      }
    });
  });
}

test("en vivo: la vez pasada, tocada abre el historial y mantenida abre la hoja; una serie hecha no se quita sola", async ({ page }) => {
  const touch = await openAt(page, LIVE.url);
  await page.getByRole("button", { name: `Serie W de ${BENCH} hecha` }).tap();
  const past = zones(page).nth(0).getByRole("button").nth(1);
  await past.tap();
  await expect(page.getByRole("dialog", { name: `${BENCH} · Serie W`, exact: true })).toBeVisible();
  await page.goBack();
  await expect(anyDialog(page)).toHaveCount(0);
  await touch.down(await middle(past));
  await expect(sheet(page, "W")).toBeVisible();
  await touch.up();
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(anyDialog(page)).toHaveCount(0);
  await expect.poll(async () => (await storedLive(page, ID))?.draft.exercises[0].sets.map((x) => x.completed)).toEqual([true, false, false, false]);
});

test("el aviso espera a que se cierre lo que esté abierto", async ({ page }) => {
  await page.goto("/home");
  await page.evaluate((k) => localStorage.removeItem(k), HOLD_HINT_KEY);
  await page.goto(LIVE.url);
  await expect(zones(page)).toHaveCount(4);
  await page.getByRole("button", { name: `Opciones de ${BENCH}` }).tap();
  await expect(anyDialog(page)).toHaveCount(1);
  await page.waitForTimeout(1800);
  await expect(page.getByText(HOLD_HINT, { exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText(HOLD_HINT, { exact: true })).toBeVisible();
  // No tapa Terminar ni la pausa: se pueden tocar con el aviso puesto.
  await page.getByRole("button", { name: "Terminar", exact: true }).tap({ timeout: 3000 });
  await expect(anyDialog(page)).toHaveCount(1);
  await expect(page.getByText(HOLD_HINT, { exact: true })).toBeVisible();
});

test("en el editor, la única serie no se puede quitar", async ({ page }) => {
  const touch = await openAt(page, SCREENS[0].url);
  const only = liveBlock(page, "Sentadillas").locator("[data-set-hold]");
  await only.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await touch.down(await middle(only));
  const s = page.getByRole("dialog", { name: "Serie 1 · Sentadillas", exact: true });
  await expect(s).toBeVisible();
  await touch.up();
  await expect(s.getByRole("button", { name: "Quitar esta serie" })).toHaveCount(0);
  await expect(s.getByText("Es la única serie. Para sacarla, quitá el ejercicio.")).toBeVisible();
});

for (const s of SCREENS)
  test(`a 320 px y letra al doble nada desborda: ${s.where}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addInitScript(() => addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = "200%")));
    await openAt(page, s.url);
    const zone = (await zones(page).nth(3).boundingBox())!;
    const kilos = (await page.getByLabel(s.kilos("3"), { exact: true }).first().boundingBox())!;
    expect(zone.x).toBeGreaterThanOrEqual(0);
    expect(zone.x + zone.width).toBeLessThanOrEqual(kilos.x + 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await zones(page).nth(3).getByRole("button").first().tap();
    await expect(sheet(page, "3").getByRole("button", { name: "Quitar esta serie" })).toBeInViewport();
  });
