import { expect, test } from "@playwright/test";
import { addDays, creds, elsewhere, signInOnce, todayLocal } from "./fixtures/helpers";

/** La temporada que todavía no empezó: la cuenta regresiva en Inicio y en el grupo. */
const ID = "e2e-countdown";
const startsIn = async (days: number, name = "Verano E2E") => {
  await elsewhere("DELETE FROM Season WHERE id = ?", [ID]);
  await elsewhere("INSERT INTO Season (id, groupId, name, startDate, endDate) VALUES (?, ?, ?, ?, ?)", [ID, creds().groups.social.id, name, addDays(todayLocal(), days), addDays(todayLocal(), days + 27)]);
};
test.afterAll(() => elsewhere("DELETE FROM Season WHERE id = ?", [ID]));

test.describe("quien es admin", () => {
  signInOnce("sofi");

  test("Inicio cuenta los días y abre el grupo; ahí están las reglas y sus acciones", async ({ page }) => {
    await startsIn(12);
    await page.goto("/home");
    await page.getByRole("region", { name: "Verano E2E" }).getByRole("link", { name: "12 días para Verano E2E" }).click();
    await expect(page).toHaveURL(new RegExp(`/group/${creds().groups.social.id}$`));
    const card = page.getByRole("region", { name: "Verano E2E" });
    await expect(card).toContainText("12 días para Verano E2E");
    await card.getByRole("button", { name: "¿Cómo se suman?" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goBack();
    await page.getByRole("button", { name: "Opciones del grupo" }).click();
    await expect(page.getByRole("link", { name: "Editar la temporada" })).toBeVisible();
  });

  test("falta un día: en singular; un nombre largo a 320 px no desborda", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await startsIn(1, "Temporada de pretemporada y otoño");
    await page.goto("/home");
    await expect(page.getByRole("link", { name: "1 día para Temporada de pretemporada y otoño" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test.describe("quien no es admin", () => {
  signInOnce("tomi");
  test("ve la misma cuenta y puede invitar", async ({ page }) => {
    await startsIn(120);
    await page.goto(`/group/${creds().groups.social.id}`);
    await expect(page.getByRole("region", { name: "Verano E2E" })).toContainText("120 días para Verano E2E");
    await expect(page.getByRole("button", { name: "Invitar" })).toBeVisible();
  });
});
