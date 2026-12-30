import { expect, test } from "@playwright/test";

test("cuenta nueva: la zona sale del teléfono, el primer objetivo vale ya y el segundo espera al lunes", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Nombre").fill("Objetivo E2E");
  await page.getByLabel("Email").fill(`objetivo-${Date.now()}@e2e.test`);
  await page.getByLabel("Contraseña", { exact: true }).fill("una-clave-larga-e2e");
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/register"));

  const note = page.getByText("Vale desde el lunes. Esta semana y las anteriores quedan como fueron.");
  await page.goto("/settings/profile");
  await expect(page.getByText(/la tomamos de tu teléfono al crear la cuenta/)).toBeVisible();
  await page.getByRole("radio", { name: "4 días por semana" }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Guardaste tu perfil")).toBeVisible();

  await page.goto("/settings");
  const row = page.getByRole("button", { name: /^Objetivo semanal/ });
  await expect(row).toContainText("4 días por semana");
  await row.click();
  const sheet = page.getByRole("dialog", { name: "¿Cuántos días por semana?" });
  await sheet.getByRole("radio", { name: "5 días por semana" }).click();
  await expect(note).toBeVisible();
  const save = sheet.getByRole("button", { name: "Guardar", exact: true });

  // Sin red avisa y conserva lo elegido.
  await page.route("**/settings", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await save.click();
  await expect(page.getByText("No pudimos conectarnos. Probá de nuevo.")).toBeVisible();
  await expect(sheet.getByRole("radio", { name: "5 días por semana" })).toBeChecked();
  await page.unroute("**/settings");

  // Con la red lenta, el botón no se puede tocar otra vez.
  let sent = 0;
  await page.route("**/settings", async (r) => {
    if (r.request().method() === "POST") {
      sent++;
      await new Promise((done) => setTimeout(done, 800));
    }
    await r.continue();
  });
  await save.click();
  await expect(sheet.locator('button[aria-busy="true"]')).toBeDisabled(); // trabajando, el nombre pasa a ser el de la espera
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Desde el lunes: 5 días por semana")).toBeVisible();
  await expect(row).toContainText("4 días por semana. Desde el lunes, 5.");
  expect(sent).toBe(1);
});
