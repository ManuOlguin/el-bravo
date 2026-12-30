import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { signInOnce } from "./fixtures/helpers";
import { FLOR, setFlorWeeks, weeksOf } from "./fixtures/stats-weeks";

// Capturas "para el dueño" de WF-5 (Stats). No corre con el resto:
//   WF5_SHOTS=antes|despues WF5_SHOTS_DIR=/ruta/absoluta/fuera/del/repo npx playwright test e2e/wf5-capturas.spec.ts --project mobile
const MODE = process.env.WF5_SHOTS;
const DIR = process.env.WF5_SHOTS_DIR;
test.skip(!MODE || !DIR, "Solo con WF5_SHOTS y WF5_SHOTS_DIR");
const after = MODE === "despues";

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const file = (name: string, width: number) => {
  const dir = path.join(DIR!, MODE!);
  mkdirSync(dir, { recursive: true });
  return path.join(dir, `${name}-${width}.png`);
};
async function open(page: Page, width: number, scale = 100) {
  await page.setViewportSize({ width, height: 812 });
  await page.goto("/stats");
  if (scale !== 100) await page.addStyleTag({ content: `html { font-size: ${scale}% }` });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "scroll horizontal").toBe(0);
}
const consistency = (page: Page) => page.getByRole("region", { name: "¿Venís cumpliendo?" });
const history = (page: Page) => page.getByRole("region", { name: "Historial" });
/** La pantalla del teléfono con `target` arriba. */
async function screen(page: Page, name: string, width: number, target: Locator) {
  await target.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76));
  await page.waitForTimeout(300);
  await page.screenshot({ path: file(name, width) });
}

const CASES: [name: string, ...args: Parameters<typeof setFlorWeeks>][] = [
  ["cero", weeksOf("1 0 1 0 2 1 0 0")],
  ["siete", weeksOf("2 2 2 2 3 7 1 1")],
  ["cambio", weeksOf("2 2 2 2 3 3 3 1"), [{ weeksAgo: 500, goal: 2 }, { weeksAgo: 3, goal: 3 }]],
  ["nueva", weeksOf("2 1")],
  ["corta", [[5], ...weeksOf("2 2 2 1")]],
  ["cumplida", weeksOf("3 3 3")],
];

test.describe("capturas como Flor", () => {
  signInOnce("flor");
  for (const width of [375, 320]) {
    test(`Stats a ${width} px`, async ({ page }) => {
      test.setTimeout(180_000);
      await setFlorWeeks(FLOR);
      await open(page, width);
      await consistency(page).screenshot({ path: file("1-cumpliendo", width) });
      await screen(page, "1-cumpliendo-pantalla", width, page.locator("main h1"));
      await screen(page, "2-historial", width, history(page));
      await page.screenshot({ path: file("3-pagina-entera", width), fullPage: true });
      if (after && (await history(page).getByRole("button", { name: "Mes anterior" }).count())) {
        await history(page).getByRole("button", { name: /, 1 entrenamiento$/ }).nth(3).click();
        await expect(history(page).getByRole("button", { name: /volver a ver el mes/ })).toBeVisible();
        await screen(page, "2b-historial-dia", width, history(page));
        await history(page).getByRole("button", { name: "Mes anterior" }).click();
        await screen(page, "2c-historial-mes-anterior", width, history(page));
      }
      for (const [name, ...args] of CASES) {
        await setFlorWeeks(...args);
        await open(page, width);
        await consistency(page).screenshot({ path: file(`4-caso-${name}`, width) });
      }
      await setFlorWeeks(FLOR);
    });
  }
  for (const width of [375, 320]) {
    test(`letra al 200 % a ${width} px`, async ({ page }) => {
      test.skip(!after, "Se compara contra la hoja elegida, no contra lo de antes");
      await setFlorWeeks(FLOR);
      await open(page, width, 200);
      await consistency(page).screenshot({ path: file("5-letra-200", width) });
      await screen(page, "5b-letra-200-historial", width, page.locator(".stats-calendar"));
    });
  }
});
