import { expect, test } from "@playwright/test";
import { login } from "./fixtures/helpers";

test("un usuario que no es admin ve 404 en la curaduría y no tiene el link en Ajustes", async ({ page }) => {
  await login(page, "tomi");
  // Se entra por el perfil: así el test falla si Ajustes vuelve a quedar sin ningún link.
  await page.goto("/profile");
  await page.getByRole("link", { name: "Ajustes", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Curaduría del catálogo" })).toHaveCount(0);
  // Con loading.tsx la respuesta ya empezó a streamear (200): lo que se verifica es la pantalla de 404.
  await page.goto("/admin/ejercicios");
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
  await expect(page).not.toHaveTitle(/Curadur/i);
});
