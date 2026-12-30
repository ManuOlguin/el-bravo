import { expect, test } from "@playwright/test";
import { loggedInPage, user } from "./fixtures/helpers";

test("invitar por link, vista previa sin cuenta, unirse, expulsar y salir pasando el grupo", async ({ browser }) => {
  const owner = await loggedInPage(browser, "vale");
  await owner.goto("/groups/new");
  await owner.getByLabel("Nombre del grupo").fill("Membresía E2E");
  await owner.getByRole("button", { name: "Crear", exact: true }).click();
  await owner.waitForURL(/\/group\/[a-z0-9]+$/);
  const groupUrl = owner.url();

  await owner.getByRole("button", { name: "Invitar", exact: true }).first().click();
  const invite = owner.getByRole("dialog", { name: "Invitar" });
  const code = (await invite.getByText(/^[A-HJ-NP-Z2-9]{8}$/).innerText()).trim();

  // Sin cuenta: se ve el grupo y nada de la gente.
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(`/groups/join?code=${code}`);
  await expect(anon.getByRole("heading", { name: "Te invitaron a Membresía E2E" })).toBeVisible();
  await expect(anon.getByText("1 miembro")).toBeVisible();
  await expect(anon.getByRole("link", { name: "Crear mi cuenta" })).toHaveAttribute("href", /next=/);
  expect(await anon.content()).not.toContain(user("vale").name);
  await expect(anon.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // Con cuenta: un solo botón.
  const member = await loggedInPage(browser, "juli");
  await member.goto(`/groups/join?code=${code}`);
  await member.getByRole("button", { name: "Unirme a Membresía E2E" }).click();
  await member.waitForURL(groupUrl);

  // El dueño lo expulsa, y el código ya no le sirve.
  await owner.goto(groupUrl);
  await owner.getByRole("button", { name: /^\d+ miembros?$/ }).click();
  await owner.getByRole("button", { name: `Opciones para ${user("juli").name}` }).click();
  await owner.getByRole("button", { name: "Expulsar del grupo" }).click();
  // Sin red avisa y no cierra nada; mientras guarda, los dos botones quedan bloqueados.
  const kick = owner.getByRole("button", { name: "Expulsar", exact: true });
  await owner.route(groupUrl, (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await owner.waitForTimeout(500); // recién abierta no acepta toques
  await kick.click();
  await expect(owner.getByText("No pudimos conectarnos. Probá de nuevo.")).toBeVisible();
  await expect(kick).toBeEnabled();
  await owner.unroute(groupUrl);
  await owner.route(groupUrl, async (r) => {
    if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, 1500));
    await r.continue();
  });
  await kick.click();
  await expect(owner.getByRole("button", { name: "No expulsar" })).toBeDisabled();
  await expect(owner.getByText(`Expulsaste a ${user("juli").name}`)).toBeVisible();
  await member.goto(`/groups/join?code=${code}`);
  await member.getByRole("button", { name: "Unirme a Membresía E2E" }).click();
  await expect(member.getByText("Un admin te sacó de este grupo", { exact: true })).toBeVisible();
  await expect(member.getByText("Pedile que te invite de nuevo.")).toBeVisible();

  // Otra persona entra, y el dueño sale pasándole el grupo.
  const heir = await loggedInPage(browser, "caro");
  await heir.goto(`/groups/join?code=${code}`);
  await heir.getByRole("button", { name: "Unirme a Membresía E2E" }).click();
  await heir.waitForURL(groupUrl);
  await owner.goto(groupUrl);
  await owner.getByRole("button", { name: /^\d+ miembros?$/ }).click();
  await owner.getByRole("button", { name: "Salir del grupo" }).click();
  await expect(owner.getByText("El grupo es tuyo. Si salís, pasa a:")).toBeVisible();
  await owner.getByRole("button", { name: "Salir y pasar el grupo" }).click();
  await owner.waitForURL(/\/groups$/);
  await heir.goto(groupUrl);
  await heir.getByRole("button", { name: /^\d+ miembros?$/ }).click();
  await expect(heir.getByText("Dueño del grupo · admin")).toBeVisible();

  for (const p of [owner, anon, member, heir]) await p.context().close();
});
