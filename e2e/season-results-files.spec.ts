import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, signInOnce } from "./fixtures/helpers";

signInOnce("ana");

// Con SEMC_SHOTS=/ruta/absoluta/fuera/del/repo deja además las capturas para el dueño.
const DIR = process.env.SEMC_SHOTS;
async function shot(page: Page, name: string) {
  if (!DIR) return;
  mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: path.join(DIR, `${name}.png`), fullPage: true });
}

test("resultados de una temporada: el PDF y, al lado, los datos", async ({ page }) => {
  const { id, publishedSeasonId } = creds().groups.bravos;
  await page.goto(`/group/${id}/season/${publishedSeasonId}/pdf`);
  const pdf = page.getByRole("button", { name: "Descargar PDF" });
  const data = page.getByRole("button", { name: "Descargar datos" });
  await expect(data).toBeVisible();
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await shot(page, `descargar-datos-${width}`);
  }

  const [first] = await Promise.all([page.waitForEvent("download"), pdf.click()]);
  expect(first.suggestedFilename()).toMatch(/\.pdf$/);
  expect(readFileSync(await first.path()).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(data).toBeEnabled();
  const [second] = await Promise.all([page.waitForEvent("download"), data.click()]);
  expect(second.suggestedFilename()).toMatch(/\.json$/);
  const text = readFileSync(await second.path(), "utf8");
  const json = JSON.parse(text) as { tablaFinal: { puesto: number; nombre: string }[]; premios: { ranking: unknown[] }[] };
  expect(json.tablaFinal[0]).toMatchObject({ puesto: 1, nombre: "Caro E2E" });
  expect(json.premios.length).toBeGreaterThan(0);
  expect(text).not.toContain("@e2e.test");

  if (!DIR) return;
  // Sin publicar todavía: así la ve quien está preparando la entrega. No se deshace: con capturas, este archivo corre solo.
  await elsewhere("UPDATE Season SET resultsReveal = 'manual', finalizedAt = NOW(3), resultsPublishedAt = NULL WHERE id = ?", [publishedSeasonId]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(data).toBeVisible();
  await shot(page, "descargar-datos-sin-publicar-375");
});
