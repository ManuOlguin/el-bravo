import { expect, test } from "@playwright/test";
import { PHOTO_PATH, elsewhere, signInOnce, user } from "./fixtures/helpers";

signInOnce("tomi");

test("contar un problema: pide texto, guarda el borrador, sobrevive sin red y agradece", async ({ page, context }) => {
  await page.goto("/help/report");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByText("Escribí qué pasó antes de enviarlo.")).toBeVisible();

  await page.getByLabel("¿Qué pasó?").fill("Toqué Guardar y quedó cargando.");
  await page.goto("/help");
  await page.goto("/help/report");
  await expect(page.getByLabel("¿Qué pasó?")).toHaveValue("Toqué Guardar y quedó cargando.");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByText("Sin conexión. Lo que escribiste sigue acá.")).toBeVisible();
  await context.setOffline(false);
  await page.getByLabel("Foto del problema").setInputFiles(PHOTO_PATH);
  await expect(page.getByText("1 foto")).toBeVisible();
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByText("Gracias. Lo leemos nosotros.")).toBeVisible();
  const rows = (await elsewhere("SELECT text, mediaKey FROM ProblemReport WHERE userId = ?", [user("tomi").id])) as { text: string; mediaKey: string | null }[];
  expect(rows).toHaveLength(1);
  expect(rows[0].text).toBe("Toqué Guardar y quedó cargando.");
  expect(rows[0].mediaKey).toContain(`reports/${user("tomi").id}/`);
});

test("quien no administra no ve los reportes", async ({ page }) => {
  await page.goto("/admin/reports");
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
  await expect(page).not.toHaveTitle(/Reportes/i);
});
