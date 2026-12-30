import { expect, test, type Page } from "@playwright/test";

// La apertura de la app instalada (`.opening` en globals.css): el logo sobre el fondo, que se abre y deja ver la app.

/**
 * Chromium no deja simular `display-mode: standalone`: se sacan las reglas de ese `@media` y se aplican sueltas,
 * como las vería la app instalada. Devuelve cuántas encontró.
 */
function asInstalled(page: Page): Promise<number> {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSMediaRule && rule.conditionText.includes("display-mode")) found.push(...Array.from(rule.cssRules, (r) => r.cssText));
      }
    }
    const style = document.createElement("style");
    style.textContent = found.join("\n");
    document.head.append(style);
    return found.length;
  });
}

test("en el navegador no hay apertura", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".opening")).toHaveCSS("display", "none");
});

test("la app instalada abre con el logo, no tapa los toques y lo suelta sola", async ({ page }) => {
  await page.goto("/login");
  expect(await asInstalled(page)).toBeGreaterThanOrEqual(2);
  const opening = page.locator(".opening");
  await expect(opening).toHaveCSS("display", "grid");
  await expect(opening).toHaveCSS("pointer-events", "none");
  // Termina sola, sin JavaScript: queda invisible y la pantalla de abajo se puede usar.
  await expect(opening).toBeHidden();
  await page.getByRole("button", { name: "Ingresar" }).click({ trial: true });
});
