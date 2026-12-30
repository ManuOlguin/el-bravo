import { expect, test } from "@playwright/test";
import { signInOnce } from "./fixtures/helpers";

signInOnce("ana");

test("Stats: todos los números en la misma página, el historial al final", async ({ page }) => {
  await page.goto("/stats");
  // Los títulos de sección; los de las tarjetas también son h2.
  const sections = /^(¿Venís cumpliendo\?|¿Cuánto entrenás\?|¿Qué entrenás\?|¿Estás más fuerte\?|Todos tus números|Historial)$/;
  await expect(page.locator("main").getByRole("heading", { level: 2 }).filter({ hasText: sections })).toHaveText([
    "¿Venís cumpliendo?",
    "¿Cuánto entrenás?",
    "¿Qué entrenás?",
    "¿Estás más fuerte?",
    "Todos tus números",
    "Historial",
  ]);
  const numbers = page.getByRole("region", { name: "Todos tus números" });
  for (const card of ["Promedios", "Tu objetivo", "¿Qué día entrenás más?", "¿A qué hora?", "Dos veces en un día"]) {
    await expect(numbers.getByRole("heading", { name: card })).toBeVisible();
  }
  await expect(numbers).toContainText(/en 12 semanas/i);
  await expect(page.locator('a[href^="/stats/numbers"]')).toHaveCount(0);

  // El período manda también en los números.
  await page.getByRole("button", { name: "4 semanas" }).click();
  await expect(page).toHaveURL(/\/stats\?range=4w$/);
  await expect(numbers).toContainText(/en 4 semanas/i);
});

test("un link viejo a Todos tus números abre Stats con su período", async ({ page }) => {
  await page.goto("/stats/numbers?range=all");
  await expect(page).toHaveURL(/\/stats\?range=all#numbers$/);
  const numbers = page.getByRole("region", { name: "Todos tus números" });
  await expect(numbers).toContainText(/desde que empezaste/i);
});

test("desde el perfil, \"Tus entrenamientos\" lleva al historial, al final de Stats", async ({ page }) => {
  await page.goto("/profile");
  await page.locator('main a[href="/stats#history"]').click();
  await expect(page).toHaveURL(/\/stats#history$/);
  await expect(page.getByRole("heading", { name: "Historial" })).toBeInViewport();
});
