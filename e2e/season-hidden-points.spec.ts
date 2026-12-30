import { expect, test } from "@playwright/test";
import { addDays, dayPoints, loggedInPage, logQuickWorkout, mondayOf, signInOnce, todayLocal } from "./fixtures/helpers";

signInOnce("sara");

test("con los puntos tapados para todos, los ajenos no se ven ni viajan", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto("/groups/new");
  await page.getByLabel("Nombre del grupo").fill("Tapados E2E");
  await page.getByRole("button", { name: "Crear", exact: true }).click();
  await page.waitForURL(/\/group\/[a-z0-9]+$/);
  const groupUrl = page.url();
  await page.getByRole("button", { name: "Invitar", exact: true }).first().click();
  const code = (await page.getByRole("dialog", { name: "Invitar" }).getByText(/^[A-HJ-NP-Z2-9]{8}$/).innerText()).trim();

  const member = await loggedInPage(browser, "vale");
  await member.goto(`/groups/join?code=${code}`);
  await member.getByRole("button", { name: "Unirme a Tapados E2E" }).click();
  await member.waitForURL(groupUrl);

  await page.goto(groupUrl);
  await page.getByRole("link", { name: "Crear temporada" }).click();
  const start = mondayOf(todayLocal());
  await page.getByLabel("Nombre").fill("A ciegas");
  await page.getByLabel("Empieza", { exact: true }).fill(start);
  await page.getByLabel("Termina", { exact: true }).fill(addDays(start, 27));
  const next = () => page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await next();
  await page.getByRole("button", { name: /^Nadie/ }).click();
  await expect(page.getByText("Es un juego, no un secreto", { exact: false })).toBeVisible();
  for (let i = 0; i < 3; i++) await next();
  await page.getByRole("button", { name: "Crear temporada" }).click();
  await page.waitForURL(groupUrl);

  await logQuickWorkout(member, { category: "Fuerza", minutes: 45 });

  await page.reload();
  const others = page.getByRole("list", { name: "Los demás, por orden alfabético" });
  await expect(others.getByRole("listitem").filter({ hasText: "Vale" }).getByRole("img", { name: "Puntos tapados" })).toBeVisible();
  // No alcanza con no dibujarlo: tampoco viaja, ni en la página ni en los datos.
  for (const headers of [undefined, { RSC: "1" }]) {
    const body = (await (await page.request.get(groupUrl, { headers })).text()).replace(/\\"/g, '"');
    expect(body).not.toMatch(new RegExp(`"points":${dayPoints(45)}\\b`));
  }
  // Vale sí ve los suyos.
  await member.goto(groupUrl);
  await expect(member.getByRole("list", { name: "Tu lugar" })).toContainText(String(dayPoints(45)));

  await page.getByRole("button", { name: "Opciones del grupo" }).click();
  await page.getByRole("dialog").getByText(/^Editar la temporada/).click();
  await page.getByRole("button", { name: "Ir a Objetivo y puntos" }).click();
  await expect(page.getByRole("button", { name: /^Nadie/ })).toBeDisabled();
  await member.context().close();
});
