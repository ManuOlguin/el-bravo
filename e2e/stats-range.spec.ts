import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { addDays, signInOnce, todayLocal } from "./fixtures/helpers";
import { FLOR, monday, setFlorWeeks } from "./fixtures/stats-weeks";

signInOnce("flor");

// Con SEMC_SHOTS=/ruta/absoluta/fuera/del/repo deja además las capturas para el dueño.
const DIR = process.env.SEMC_SHOTS;
async function shot(page: Page, name: string, fullPage = false) {
  if (!DIR) return;
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(DIR, `${name}.png`), fullPage });
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
const year = todayLocal().slice(0, 4);
/** Las fechas de cada entrenamiento de FLOR. */
const dates = FLOR.flatMap((days, i) => days.map((d) => addDays(monday(FLOR.length - 1 - i), d)));
const between = (from: string, to: string) => dates.filter((d) => d >= from && d <= to).length;
const workouts = (n: number) => `${n} ${n === 1 ? "entrenamiento" : "entrenamientos"}`;

for (const width of [375, 320]) {
  test.describe(`períodos de Stats a ${width} px`, () => {
    test.use({ viewport: { width, height: 812 } });
    test.beforeEach(() => setFlorWeeks(FLOR));

    test("cinco opciones en dos renglones parejos, y el año manda en todo", async ({ page }) => {
      await page.goto("/stats");
      const picker = page.getByRole("group", { name: "Período" });
      await expect(picker.getByRole("button")).toHaveText(["4 semanas", "12 semanas", "Todo", year, "Entre dos fechas"]);
      const boxes = await Promise.all((await picker.getByRole("button").all()).map(async (b) => (await b.boundingBox())!));
      const rows = boxes.map((b) => Math.round(b.y));
      expect(rows).toEqual([rows[0], rows[0], rows[0], rows[3], rows[3]]);
      expect(rows[3]).toBeGreaterThan(rows[0]);
      // Los dos renglones terminan en el mismo borde.
      expect(Math.abs(boxes[2].x + boxes[2].width - (boxes[4].x + boxes[4].width))).toBeLessThanOrEqual(1);
      await shot(page, `stats-12-semanas-${width}`);

      const steps = await page.evaluate(() => window.history.length);
      await picker.getByRole("button", { name: year, exact: true }).click();
      await expect(page).toHaveURL(/\/stats\?range=this-year$/);
      expect(await page.evaluate(() => window.history.length), "elegir no suma un paso atrás").toBe(steps);
      const n = between(`${year}-01-01`, todayLocal());
      await expect(page.getByRole("region", { name: "¿Cuánto entrenás?" })).toContainText(`${workouts(n)} en ${year}`);
      await expect(page.getByRole("region", { name: "Todos tus números" })).toContainText(new RegExp(`en ${year}`, "i"));
      await expect(page.getByRole("region", { name: "Historial" })).toContainText(workouts(n));
      await noSideScroll(page);
      await shot(page, `stats-anio-${width}`);
      await shot(page, `stats-anio-completa-${width}`, true);
    });

    test("entre dos fechas: números, cuadraditos e historial de esos días, y vuelve al volver", async ({ page }) => {
      // De un miércoles a un martes: corta la primera semana y la última.
      const [from, to] = [addDays(monday(7), 2), addDays(monday(3), 1)];
      await page.goto("/stats");
      await page.getByRole("button", { name: "Entre dos fechas" }).click();
      const sheet = page.getByRole("dialog", { name: "Entre dos fechas" });
      await expect(sheet.getByLabel("Hasta")).toHaveValue(todayLocal());
      await shot(page, `stats-elegir-fechas-${width}`);
      await sheet.getByLabel("Desde").fill(to);
      await sheet.getByLabel("Hasta").fill(from);
      await sheet.getByRole("button", { name: "Ver estas fechas" }).click();
      await expect(sheet.getByText("No puede ser antes del inicio.")).toBeVisible();
      await shot(page, `stats-elegir-fechas-error-${width}`);
      await sheet.getByLabel("Desde").fill(from);
      await sheet.getByLabel("Hasta").fill(to);
      await sheet.getByRole("button", { name: "Ver estas fechas" }).click();
      await expect(sheet).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`/stats\\?range=${from}\\.\\.${to}$`));

      const n = between(from, to);
      await expect(page.getByRole("region", { name: "¿Cuánto entrenás?" })).toContainText(workouts(n));
      // Cinco semanas tocadas, las cinco cumplidas: FLOR cumple desde hace siete.
      const card = page.getByRole("region", { name: "Tu constancia" });
      await expect(card).toContainText(/\dde 5semanas cumplidas/);
      await expect(card.locator('[data-weeks="many"] .stats-date')).toHaveCount(5);
      const numbers = page.getByRole("region", { name: "Todos tus números" });
      await expect(numbers).toContainText("Cuenta semanas enteras.");
      const history = page.getByRole("region", { name: "Historial" });
      await expect(history).toContainText(workouts(n));
      await expect(history.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
      const inLastMonth = dates.filter((d) => d >= from && d <= to && d.slice(0, 7) === to.slice(0, 7)).length;
      await expect(history.getByRole("region", { name: /^Entrenamientos de / }).getByRole("listitem")).toHaveCount(inLastMonth);
      // En el calendario, una semana de afuera no se pinta aunque se haya cumplido: sus días no se ven.
      const met = [7, 6, 5, 4, 3].filter((w) => [monday(w), addDays(monday(w), 6)].some((d) => d.slice(0, 7) === to.slice(0, 7)));
      await expect(history.locator(".stats-calendar-row[data-met]")).toHaveCount(met.length);
      await noSideScroll(page);
      await shot(page, `stats-fechas-${width}`);
      await shot(page, `stats-fechas-completa-${width}`, true);

      await history.getByRole("listitem").first().getByRole("link").click();
      await page.waitForURL(/\/workout\//);
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`range=${from}\\.\\.${to}`));
      await expect(card).toContainText("semanas cumplidas");
    });

    test("letra al 200 %: las opciones bajan de renglón y nada se sale", async ({ page }) => {
      await page.goto(`/stats?range=${addDays(monday(60), 0)}..${todayLocal()}`);
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      await noSideScroll(page);
      for (const b of await page.getByRole("group", { name: "Período" }).getByRole("button").all()) {
        const box = (await b.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await shot(page, `stats-letra-200-${width}`);
    });
  });
}

test("un período de antes de empezar: ceros, sin romperse; uno mal escrito, el de siempre", async ({ page }) => {
  await setFlorWeeks(FLOR);
  await page.goto("/stats?range=2020-01-01..2020-02-01");
  await expect(page.getByRole("region", { name: "¿Cuánto entrenás?" })).toContainText("0 entrenamientos");
  await expect(page.getByRole("region", { name: "Tu constancia" })).toContainText("0semanas cumplidas");
  await shot(page, "stats-fechas-vacias-375", true);
  await page.goto("/stats?range=2026-05-05..2026-01-01");
  await expect(page.getByRole("button", { name: "12 semanas" })).toHaveAttribute("aria-pressed", "true");
});
