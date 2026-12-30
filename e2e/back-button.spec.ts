import { expect, test, type Page } from "@playwright/test";
import { creds, signInOnce } from "./fixtures/helpers";
import { FLOR, setFlorWeeks } from "./fixtures/stats-weeks";

// El atrás del teléfono: `page.goBack()`.

const reactions = (page: Page) => page.getByRole("group", { name: "Reacciones", exact: true });
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name, exact: true });

/** Las reacciones tardan `ms` en contestar, como con mala señal. */
async function slowReactions(page: Page, ms: number) {
  await page.route(/\/workout\//, async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, ms));
    await route.continue().catch(() => {});
  });
}
const react = (page: Page) => reactions(page).getByRole("button", { name: /^Reaccionar con / }).first().click();

test.describe("un entrenamiento abierto desde Stats", () => {
  signInOnce("flor");

  test("un solo atrás vuelve al día elegido, aunque una reacción siga viajando", async ({ page }) => {
    await setFlorWeeks(FLOR);
    await page.goto("/home");
    await tab(page, "Stats").click();
    const history = page.getByRole("region", { name: "Historial" });
    const day = history.locator(".stats-calendar-day:not([data-out])").and(page.getByRole("button")).first();
    const only = history.getByRole("region", { name: /^Entrenamientos del / }).getByRole("listitem");
    for (const pending of [false, true]) {
      if (pending) await slowReactions(page, 6_000);
      else await day.click();
      await expect(only).toHaveCount(1);
      await only.getByRole("link").click();
      await page.waitForURL(/\/workout\//);
      await expect(reactions(page)).toBeVisible();
      if (pending) await react(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/stats\?dia=/);
      await expect(only).toHaveCount(1, { timeout: 2_500 });
      await expect(day, "sigue elegido").toHaveAttribute("aria-pressed", "true");
    }
  });
});

test.describe("un entrenamiento abierto desde otras pantallas", () => {
  signInOnce("ana");
  const bravos = () => `/group/${creds().groups.bravos.id}`;

  for (const [from, path] of [["Inicio", () => "/home"], ["el grupo", bravos]] as const) {
    test(`desde ${from}, un solo atrás vuelve aunque una reacción siga viajando`, async ({ page }) => {
      await page.goto(path());
      const card = page.locator('main a[href^="/workout/c"]:visible').first();
      await card.click();
      await page.waitForURL(/\/workout\/c/);
      await expect(page.getByRole("link", { name: "Volver" })).toBeVisible();
      await expect(reactions(page)).toHaveCount(1);
      await slowReactions(page, 6_000);
      await react(page);
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`${path()}$`));
      await expect(card).toBeVisible({ timeout: 2_500 });
    });
  }
});

test.describe("atrás desde una pestaña", () => {
  signInOnce("ana");
  const title = (page: Page, name: string | RegExp) => page.locator("main h1").filter({ hasText: name });
  const go = async (page: Page, name: string, path: string) => {
    await tab(page, name).click();
    await page.waitForURL(`**${path}`);
    await page.waitForTimeout(300);
  };
  test.beforeEach(async ({ page }) => {
    await page.goto("about:blank");
  });

  test("Grupos → Stats → Perfil: un atrás va a Inicio y el siguiente sale", async ({ page }) => {
    await page.goto("/home");
    await go(page, "Grupos", "/groups");
    await go(page, "Stats", "/stats");
    await go(page, "Perfil", "/profile");
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(title(page, "Inicio")).toHaveCount(1);
    await expect(tab(page, "Inicio")).toHaveAttribute("aria-current", "page");
    await page.goBack();
    expect(page.url()).toBe("about:blank");
  });

  test("ir y volver por las pestañas no arma un círculo: desde Inicio se sale", async ({ page }) => {
    await page.goto("/home");
    for (let i = 0; i < 3; i++) {
      await go(page, "Stats", "/stats");
      await go(page, "Inicio", "/home");
    }
    await go(page, "Grupos", "/groups");
    await page.getByRole("link", { name: "El Bravo, ir a Inicio" }).click();
    await page.waitForURL("**/home");
    await page.waitForTimeout(300);
    await page.goBack();
    expect(page.url()).toBe("about:blank");
  });

  test("una pestaña tocada desde una pantalla interna: atrás va a Inicio, no a la interna", async ({ page }) => {
    await page.goto("/home");
    await go(page, "Grupos", "/groups");
    const group = `/group/${creds().groups.bravos.id}`;
    await page.locator(`main a[href="${group}"]`).first().click();
    await page.waitForURL(`**${group}`);
    await go(page, "Stats", "/stats");
    // La pantalla no salta al scroll de la entrada por la que pasó.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(title(page, "Inicio")).toHaveCount(1);
    await page.goBack();
    expect(page.url()).toBe("about:blank");
  });

  test("entrando directo a una pestaña, atrás va a Inicio", async ({ page }) => {
    await page.goto("/groups");
    await page.waitForLoadState("networkidle");
    await title(page, "Grupos").click();
    await page.waitForTimeout(300);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(title(page, "Inicio")).toHaveCount(1);
    await page.goBack();
    expect(page.url()).toBe("about:blank");
  });

  test("desde una notificación: atrás va a la pantalla anterior, y desde la pestaña a Inicio", async ({ page }) => {
    const group = `/group/${creds().groups.bravos.id}`;
    await page.goto(group);
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Volver" }).click();
    await page.waitForURL("**/groups");
    await page.waitForTimeout(300);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(title(page, "Inicio")).toHaveCount(1);
  });

  test("volver a Inicio conserva la altura en la que estaba", async ({ page }) => {
    await page.goto("/home");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(200);
    await go(page, "Stats", "/stats");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect(title(page, "Inicio")).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  });
});
