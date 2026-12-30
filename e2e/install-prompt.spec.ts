import { expect, test, type Page } from "@playwright/test";
import { signInOnce } from "./fixtures/helpers";

test.use({
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
});
signInOnce("rita");

/** Chrome manda este evento al cargar y otra vez en cada cambio de pantalla. */
const offerFromChrome = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));

const card = (page: Page) => page.getByRole("dialog", { name: "Instalá El Bravo en tu celular" });

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

for (const close of ["Ahora no", "Cerrar"]) {
  test(`"${close}" en el aviso de instalar: no vuelve al cambiar de pantalla, al recargar ni en otra sesión`, async ({ page, context }) => {
    await open(page, "/home");
    await offerFromChrome(page);
    await card(page).getByRole("button", { name: close }).click();
    await expect(card(page)).toHaveCount(0);

    for (const [name, path] of [["Grupos", "/groups"], ["Stats", "/stats"], ["Perfil", "/profile"]]) {
      await page.getByTestId("bottom-stack").getByRole("link", { name, exact: true }).click();
      await page.waitForURL(`**${path}`);
      await offerFromChrome(page);
      await page.waitForTimeout(300);
      await expect(card(page)).toHaveCount(0);
    }
    await page.reload();
    await page.waitForLoadState("networkidle");
    await offerFromChrome(page);
    await page.waitForTimeout(300);
    await expect(card(page)).toHaveCount(0);

    const later = await context.newPage(); // otra pestaña: otra sesión de navegación
    await open(later, "/home");
    await offerFromChrome(later);
    await later.waitForTimeout(300);
    await expect(card(later)).toHaveCount(0);
  });
}

test("el aviso de instalar espera a que se cierre la hoja abierta y sale una sola vez por sesión", async ({ page }) => {
  await open(page, "/settings");
  await page.getByRole("button", { name: /^Novedades/ }).click();
  const sheet = page.getByRole("dialog", { name: "Qué hay de nuevo" });
  await expect(sheet).toBeVisible();
  await offerFromChrome(page);
  await page.waitForTimeout(300);
  await expect(card(page)).toHaveCount(0);
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(card(page)).toBeVisible();

  // Sin tocarlo: recargar no lo trae de nuevo, y desde Ajustes se puede instalar igual.
  await page.reload();
  await page.waitForLoadState("networkidle");
  await offerFromChrome(page);
  await page.waitForTimeout(300);
  await expect(card(page)).toHaveCount(0);
  await page.getByRole("button", { name: /^Instalar en el teléfono/ }).click();
  await expect(page.getByRole("dialog", { name: "Instalar la app" }).getByRole("button", { name: "Instalar" })).toBeVisible();
});
