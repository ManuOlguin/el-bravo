import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { elsewhere, signInOnce, storedLive, user } from "./fixtures/helpers";

/** Ordenar los ejercicios: mantener apretado y arrastrar, o "Ordenar" en el ⋯ y las flechas. El dedo va por CDP: Playwright solo sabe tocar. */
const ID = "e2e-sort";
const NAMES = ["Press de Banca", "Sentadillas", "Remo con Barra", "Press Militar", "Dominadas", "Plancha"];
const SCREENS = [
  ["el editor", `/routines/${ID}/edit`],
  ["en vivo", `/routines/${ID}/live`],
  ["registrar", `/workout/new?routine=${ID}`],
] as const;

signInOnce("wilma");
test.beforeAll(async () => {
  await elsewhere("DELETE FROM Routine WHERE id = ?", [ID]);
  await elsewhere("INSERT INTO Routine (id, name, userId) VALUES (?, 'Para ordenar', ?)", [ID, user("wilma").id]);
  for (const [i, name] of NAMES.entries()) {
    await elsewhere("INSERT INTO RoutineExercise (id, routineId, exerciseId, position, restSeconds) SELECT ?, ?, id, ?, 90 FROM Exercise WHERE name = ? LIMIT 1", [`${ID}-${i}`, ID, String(i), name]);
    for (const j of [0, 1]) await elsewhere("INSERT INTO RoutineSet (id, routineExerciseId, position, targetReps) VALUES (?, ?, ?, 8)", [`${ID}-${i}-${j}`, `${ID}-${i}`, String(j)]);
  }
});
test.afterAll(() => elsewhere("DELETE FROM Routine WHERE id = ?", [ID]));

const heads = (page: Page) => page.locator("[data-sort-anchor]");
/** El nombre lleva pegado el "?" que abre la ficha. */
const order = async (page: Page) => (await heads(page).allInnerTexts()).map((t) => t.split("\n")[0].replace(/\s*\?$/, "").trim());
const sorter = (page: Page) => page.getByRole("dialog", { name: "Ordenar" });
const middle = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + Math.min(60, b.width / 2), y: b.y + Math.min(20, b.height / 2) };
};
const touch = (cdp: CDPSession, page: Page) => ({
  down: (p: { x: number; y: number }) => cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }),
  up: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
  async slide(x: number, from: number, to: number, steps = 12) {
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from + ((to - from) * i) / steps }] });
      await page.waitForTimeout(16);
    }
  },
});
const openAt = async (page: Page, url: string) => {
  await page.goto(url);
  await expect(heads(page)).toHaveCount(NAMES.length);
  // Hasta que React esté: el menú abre y cierra.
  await page.getByRole("button", { name: "Opciones de Press de Banca" }).tap();
  await expect(page.getByRole("dialog", { name: "Press de Banca", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Press de Banca", exact: true })).toBeHidden();
  return touch(await page.context().newCDPSession(page), page);
};
const second = ["Press de Banca", "Remo con Barra", "Press Militar", "Dominadas", "Sentadillas", "Plancha"];

for (const [where, url] of SCREENS) {
  test.describe(where, () => {
    test("mantener apretado, arrastrar y soltar lo cambia de lugar; Deshacer lo devuelve", async ({ page }) => {
      const finger = await openAt(page, url);
      await heads(page).nth(1).evaluate((e) => e.scrollIntoView({ block: "center" }));
      const h = await middle(heads(page).nth(1));
      await finger.down(h);
      await expect(sorter(page)).toBeVisible();
      await expect(sorter(page)).toBeFocused();
      const row = sorter(page).locator("li[data-lifted]");
      const box = (await row.boundingBox())!;
      expect(h.y).toBeGreaterThanOrEqual(box.y - 1);
      expect(h.y).toBeLessThanOrEqual(box.y + box.height + 1);
      const target = (await sorter(page).getByRole("listitem").nth(4).boundingBox())!;
      await finger.slide(h.x, h.y, target.y + target.height / 2);
      await expect(row).toContainText("5");
      await finger.up();
      await expect(sorter(page)).toBeHidden();
      expect(await order(page)).toEqual(second);
      await expect(page.getByText("Sentadillas quedó en el lugar 5.")).toBeVisible();
      await expect(heads(page).nth(4)).toBeInViewport();
      // Soltar no tocó nada de atrás.
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      expect(await page.evaluate(() => String(getSelection()))).toBe("");
      await page.getByRole("button", { name: "Deshacer" }).tap();
      await expect.poll(() => order(page)).toEqual(NAMES);
    });

    test("sin arrastrar: Ordenar del menú, flechas y el teclado; el foco no se pierde", async ({ page }) => {
      await openAt(page, url);
      await page.getByRole("button", { name: "Opciones de Sentadillas" }).tap();
      const menu = page.getByRole("dialog", { name: "Sentadillas", exact: true });
      await expect(menu.getByRole("button", { name: /^(Subir|Bajar)$/ })).toHaveCount(0);
      await menu.getByRole("button", { name: "Ordenar" }).tap();
      const s = sorter(page);
      await expect(s.getByRole("button", { name: "Sentadillas, lugar 2 de 6" })).toBeFocused();
      const down = s.getByRole("button", { name: "Bajar Sentadillas" });
      for (const target of [down, s.getByRole("button", { name: "Subir Sentadillas" }), s.locator("[data-grip]").first()]) {
        const b = (await target.boundingBox())!;
        expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      }
      await down.tap();
      await down.tap();
      await expect(s.getByRole("button", { name: "Sentadillas, lugar 4 de 6" })).toBeVisible();
      await expect(s.getByText("Sentadillas, lugar 4 de 6", { exact: true })).toBeAttached();
      await s.getByRole("button", { name: "Sentadillas, lugar 4 de 6" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(s.getByRole("button", { name: "Sentadillas, lugar 5 de 6" })).toBeFocused();
      await s.getByRole("button", { name: "Listo" }).tap();
      await expect(s).toBeHidden();
      expect(await order(page)).toEqual(second);
      await expect(page.getByText("Cambiaste el orden.")).toBeVisible();
    });
  });
}

test("deslizar sobre el nombre sigue siendo scroll, y un toque corto abre la ficha", async ({ page }) => {
  const finger = await openAt(page, SCREENS[0][1]);
  await heads(page).nth(1).evaluate((e) => e.scrollIntoView({ block: "center" }));
  const from = await page.evaluate(() => scrollY);
  const h = await middle(heads(page).nth(1));
  await finger.down(h);
  await finger.slide(h.x, h.y, h.y - 200, 8);
  await finger.up();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(from + 60);
  await page.waitForTimeout(600);
  await expect(sorter(page)).toBeHidden();
  await heads(page).nth(2).getByRole("button").tap();
  await expect(page.getByRole("dialog", { name: "Remo con Barra", exact: true })).toBeVisible();
});

test("soltar sin mover deja la lista abierta para usar la manija; atrás la cierra sin salir", async ({ page }) => {
  const finger = await openAt(page, SCREENS[0][1]);
  await heads(page).nth(1).evaluate((e) => e.scrollIntoView({ block: "center" }));
  await finger.down(await middle(heads(page).nth(1)));
  await expect(sorter(page)).toBeVisible();
  await finger.up();
  const s = sorter(page);
  await expect(s.getByRole("button", { name: "Listo" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator("dialog[open]")).toHaveCount(1);

  const grip = await middle(s.locator("[data-grip]").nth(3));
  const top = (await s.getByRole("listitem").nth(0).boundingBox())!;
  await finger.down(grip);
  await finger.slide(grip.x, grip.y, top.y + 8);
  await finger.up();
  await expect(s.getByRole("button", { name: "Press Militar, lugar 1 de 6" })).toBeVisible();
  await page.goBack();
  await expect(s).toBeHidden();
  await expect(page).toHaveURL(/\/edit$/);
  expect((await order(page))[0]).toBe("Press Militar");
});

test("en vivo: el orden queda guardado en el teléfono, y ni las series hechas ni el descanso cambian", async ({ page }) => {
  const finger = await openAt(page, SCREENS[1][1]);
  await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).tap();
  const rest = page.getByRole("timer");
  await expect(rest.first()).toBeVisible();
  const h = await middle(heads(page).first());
  await finger.down(h);
  await expect(sorter(page)).toBeVisible();
  await expect(sorter(page).locator("li").first()).toContainText("1 de 2");
  const target = (await sorter(page).getByRole("listitem").nth(1).boundingBox())!;
  await finger.slide(h.x, h.y, target.y + target.height / 2);
  await finger.up();
  await expect(sorter(page)).toBeHidden();
  await expect(rest.first()).toBeVisible();
  await expect.poll(async () => (await storedLive(page, ID))?.draft.exercises.map((e) => e.sets.filter((x) => x.completed).length)).toEqual([0, 1, 0, 0, 0, 0]);
  await page.reload();
  await expect.poll(async () => (await order(page)).slice(0, 2)).toEqual(["Sentadillas", "Press de Banca"]);
});

test("a 320 px y letra al doble: los nombres enteros, nada desborda y Deshacer baja de renglón", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = "200%")));
  await openAt(page, SCREENS[0][1]);
  await page.getByRole("button", { name: "Opciones de Remo con Barra" }).tap();
  await page.getByRole("dialog", { name: "Remo con Barra", exact: true }).getByRole("button", { name: "Ordenar" }).tap();
  const s = sorter(page);
  await s.getByRole("button", { name: "Bajar Remo con Barra" }).tap();
  const fits = await s.getByRole("listitem").evaluateAll((rows) => rows.every((r) => r.querySelector<HTMLElement>("[data-name]")!.offsetHeight <= r.clientHeight && r.scrollWidth <= r.clientWidth));
  expect(fits).toBe(true);
  // Con las flechas puestas el nombre sigue siendo un nombre y no una letra por renglón.
  expect((await s.locator("[data-picked] [data-name]").boundingBox())!.width).toBeGreaterThan(80);
  await s.getByRole("button", { name: "Listo" }).tap();
  await expect
    .poll(async () => {
      const text = await page.getByText("Cambiaste el orden.").boundingBox();
      const undo = await page.getByRole("button", { name: "Deshacer" }).boundingBox();
      return !!text && !!undo && text.y > 0 && undo.y >= text.y + text.height - 1;
    })
    .toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
