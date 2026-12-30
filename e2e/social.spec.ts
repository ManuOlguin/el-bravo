import { expect, test, type Page } from "@playwright/test";
import { logQuickWorkout, loggedInPage, todayLocal, user } from "./fixtures/helpers";

let sofi: Page;
let tomi: Page;
test.beforeAll(async ({ browser }) => {
  sofi = await loggedInPage(browser, "sofi");
  tomi = await loggedInPage(browser, "tomi");
});
test.afterAll(() => Promise.all([sofi, tomi].map((p) => p.context().close())));

test("seguir y dejar de seguir; perfil ajeno sin email", async () => {
  const target = user("tomi");

  await sofi.goto(`/u/${target.id}`);
  await expect(sofi.getByRole("heading", { name: target.name })).toBeVisible();
  await sofi.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(sofi.getByRole("button", { name: "Siguiendo", exact: true })).toBeVisible();
  await sofi.reload();
  await expect(sofi.getByRole("button", { name: "Siguiendo", exact: true })).toBeVisible();

  await sofi.getByRole("button", { name: "Siguiendo", exact: true }).click();
  // Dejar de seguir no pregunta: se deshace.
  await expect(sofi.getByText(/^Dejaste de seguir a Tomi/)).toBeVisible();
  await sofi.getByRole("button", { name: "Deshacer" }).click();
  await expect(sofi.getByRole("button", { name: "Siguiendo", exact: true })).toBeVisible();
  await sofi.reload();
  await sofi.getByRole("button", { name: "Siguiendo", exact: true }).click();
  await expect(sofi.getByRole("button", { name: "Seguir", exact: true })).toBeVisible();
  await sofi.reload();
  await expect(sofi.getByRole("button", { name: "Seguir", exact: true })).toBeVisible();

  // El email no aparece ni en la página ni en el payload RSC que viaja al cliente.
  await expect(sofi.getByText(target.email)).toHaveCount(0);
  const html = await (await sofi.request.get(`/u/${target.id}`)).text();
  expect(html).not.toContain(target.email);
  const rsc = await (await sofi.request.get(`/u/${target.id}`, { headers: { RSC: "1" } })).text();
  expect(rsc).not.toContain(target.email);
  expect(rsc).not.toContain("passwordHash");
});

test("quien prende \"Arranque de semana\" se entera de quién fue el primero", async () => {
  // Nace apagada: prenderla en la app prende también el teléfono.
  await tomi.goto("/settings/notifications");
  await tomi.getByRole("switch", { name: "Arranque de semana" }).click();
  const sheet = tomi.getByRole("dialog");
  await expect(sheet.getByRole("switch", { name: /En la app/ })).toBeChecked();
  await expect(sheet.getByRole("switch", { name: /Al teléfono/ })).toBeChecked();

  await logQuickWorkout(sofi, { category: "Running", minutes: 30, date: todayLocal() });
  await tomi.goto("/home");
  const bell = tomi.getByRole("link", { name: /^Notificaciones, \d+ sin ver$/ });
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(tomi).toHaveURL(/\/notifications$/);
  await expect(tomi.getByText(/Sofi E2E fue el primero en arrancar la semana en Social E2E/)).toBeVisible();
});
