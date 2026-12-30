import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { creds, login, user } from "./fixtures/helpers";

/** Screenshot de página completa adjunto al reporte + chequeo de scroll horizontal y errores de JS. */
async function check(page: Page, testInfo: TestInfo, path: string, name: string) {
  const errors: string[] = [];
  const onError = (e: Error) => errors.push(e.message);
  page.on("pageerror", onError);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main, body").first()).toBeVisible();
  await expect(page.getByText("No encontramos esta página")).toHaveCount(0);
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect.soft(scrollWidth, `${name}: scroll horizontal (${scrollWidth} > ${innerWidth})`).toBeLessThanOrEqual(innerWidth);
  const file = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  await testInfo.attach(name, { path: file, contentType: "image/png" });
  page.off("pageerror", onError);
  expect.soft(errors, `${name}: errores de JS`).toEqual([]);
}

test("páginas públicas", async ({ page }, testInfo) => {
  await check(page, testInfo, "/login", "login");
  await check(page, testInfo, "/register", "register");
  await check(page, testInfo, "/licenses", "licenses");
});

test("páginas principales con sesión", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const { bravos } = creds().groups;
  await login(page, "ana");
  const pages: [string, string][] = [
    ["/home", "home"],
    ["/groups", "groups"],
    ["/groups/new", "groups-new"],
    [`/group/${bravos.id}`, "group"],
    [`/group/${bravos.id}/settings`, "group-settings"],
    [`/group/${bravos.id}/season/${bravos.publishedSeasonId}`, "season-reveal"],
    [`/group/${bravos.id}/season/${bravos.seasonId}/edit`, "season-edit"],
    [`/group/${bravos.id}/season/new`, "season-new"],
    ["/workout/new", "workout-new"],
    ["/routines", "routines"],
    ["/routines/new", "routines-new"],
    [`/routines/${creds().routines.anaPush}`, "routine-detail"],
    [`/routines/${creds().routines.anaPush}/live`, "routine-live"],
    ["/stats", "stats"],
    ["/profile", "profile"],
    [`/u/${user("beto").id}`, "user-profile"],
    [`/u/${user("beto").id}/followers`, "user-followers"],
    ["/u", "user-search"],
    ["/notifications", "notifications"],
    ["/settings", "settings"],
    ["/settings/profile", "settings-profile"],
    ["/settings/password", "settings-password"],
    ["/settings/notifications", "settings-notifications"],
  ];
  for (const [path, name] of pages) await check(page, testInfo, path, name);
  // La primera vez se ve la entrega; ya vista, los resultados.
  await page.evaluate((id) => localStorage.setItem(`season-revealed:${id}`, "1"), bravos.publishedSeasonId);
  await check(page, testInfo, `/group/${bravos.id}/season/${bravos.publishedSeasonId}`, "season-results");
});

test("la hoja del ejercicio ofrece el 3D y un aviso de cierre viejo no la cierra", async ({ page }) => {
  await login(page, "ana");
  await page.goto(`/routines/${creds().routines.anaPush}/live`);
  await page.getByRole("heading", { name: "Press de Banca", exact: true }).getByRole("button").click();
  const sheet = page.getByRole("dialog", { name: "Press de Banca" });
  // Sin tocarlo: el modelo necesita WebGL, que no se prueba acá.
  await expect(sheet.getByRole("button", { name: "Ver en 3D" })).toBeVisible();
  // El navegador puede avisar tarde de un cierre anterior, con la hoja ya reabierta.
  await sheet.evaluate((d) => d.dispatchEvent(new Event("close")));
  await page.waitForTimeout(300);
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
});
