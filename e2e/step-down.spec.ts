import { expect, test } from "@playwright/test";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

// Nico administra "Temporadas E2E" con Sara, la dueña. Al terminar queda como en la siembra: miembro.
signInOnce("nico");
const role = (value: string) =>
  elsewhere("UPDATE GroupMember SET role = ? WHERE groupId = ? AND userId = ?", [value, creds().groups.temporadas.id, user("nico").id]);
test.beforeAll(() => role("admin"));
test.afterAll(() => role("member"));

test("un admin deja de serlo desde la lista de miembros, con confirmación", async ({ page }) => {
  await page.goto(`/group/${creds().groups.temporadas.id}`);
  await page.getByRole("button", { name: /^\d+ miembros?$/ }).click();
  const members = page.getByRole("dialog", { name: "2 miembros" });
  const ask = page.getByRole("dialog", { name: "¿Dejar de ser admin?" });

  // Arrepentirse vuelve a la lista y no cambia nada.
  await members.getByRole("button", { name: "Dejar de ser admin" }).click();
  await expect(members).toBeHidden();
  await page.waitForTimeout(500); // recién abierta no acepta toques
  await ask.getByRole("button", { name: "Seguir como admin" }).click();
  await expect(members.getByText("Admin", { exact: true })).toBeVisible();

  await members.getByRole("button", { name: "Dejar de ser admin" }).click();
  await page.waitForTimeout(500);
  await ask.getByRole("button", { name: "Dejar de ser admin" }).click();
  await expect(page.getByText("Ya no sos admin")).toBeVisible();
  await expect(ask).toBeHidden();
  // Sigue en el grupo, sin nada de admin.
  await expect(members).toBeVisible();
  await expect(members.getByText("Admin", { exact: true })).toHaveCount(0);
  await expect(members.getByRole("button", { name: /^Opciones para/ })).toHaveCount(0);
  await expect(members.getByRole("button", { name: "Dejar de ser admin" })).toHaveCount(0);
});

test.describe("la dueña", () => {
  signInOnce("sara");
  test("no lo ve: antes tiene que pasar el grupo", async ({ page }) => {
    await page.goto(`/group/${creds().groups.temporadas.id}`);
    await page.getByRole("button", { name: /^\d+ miembros?$/ }).click();
    await expect(page.getByRole("button", { name: "Salir del grupo" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Dejar de ser admin" })).toHaveCount(0);
  });
});
